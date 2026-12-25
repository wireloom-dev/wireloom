// The promises of the contracts (WP-001) that neither the compiler nor a unit test can see:
// every Angular name of plan/PARITY.md is an exported symbol, input, output, command or method, and
// every work package of the waves 2 to 4 finds its stubs inside the paths it owns.
// `--list` prints the files each work package replaces.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { loadManifest, matchesPattern } from '../plan/lib.mjs';
import { root } from './run.mjs';

const read = (file) => readFileSync(join(root, file), 'utf8');
const problems = [];

const entryPoints = ['kernel', 'primitives', 'core'].flatMap((name) =>
  Object.values(JSON.parse(read(`packages/${name}/package.json`)).exports)
    .filter((path) => path.endsWith('.ts'))
    .map((path) => join(root, 'packages', name, path)),
);
const { options } = ts.parseJsonConfigFileContent(
  ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile).config,
  ts.sys,
  root,
);
const program = ts.createProgram(entryPoints, { ...options, noEmit: true, types: [] });
const checker = program.getTypeChecker();

const resolved = (symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
const exported = new Map();
for (const entry of entryPoints) {
  const module = checker.getSymbolAtLocation(program.getSourceFile(entry));
  for (const symbol of module ? checker.getExportsOfModule(module) : []) exported.set(symbol.name, resolved(symbol));
}

const typeOf = (name) => {
  const symbol = exported.get(name);
  if (!symbol) throw new Error(`"${name}" is not exported`);
  return checker.getDeclaredTypeOfSymbol(symbol);
};
const membersOf = (name) => new Set(checker.getPropertiesOfType(typeOf(name)).map((member) => member.name));

/** The literal value of an expression in decorator metadata, as far as this check needs it. */
function literal(node) {
  if (!node) return undefined;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isIdentifier(node)) return node.text;
  if (!ts.isObjectLiteralExpression(node)) return undefined;
  return Object.fromEntries(
    node.properties.filter(ts.isPropertyAssignment).map((entry) => [entry.name.text, literal(entry.initializer)]),
  );
}

/** What a template can write for each exported component and directive. */
const directives = new Map();
function directive(name) {
  if (directives.has(name)) return directives.get(name);
  const declaration = exported.get(name)?.valueDeclaration;
  if (!declaration || !ts.isClassDeclaration(declaration)) return null;
  const decorator = (ts.getDecorators(declaration) ?? []).find((candidate) =>
    /^(Component|Directive)$/.test(candidate.expression.expression?.text),
  );
  if (!decorator) return null;
  const metadata = literal(decorator.expression.arguments[0]) ?? {};
  const entry = { name, selectors: (metadata.selector ?? '').split(/,\s*/), inputs: new Set(), outputs: new Set() };
  for (const member of checker.getPropertiesOfType(typeOf(name))) {
    const kind = checker.getTypeOfSymbol(member).symbol?.name;
    if (/^(InputSignal|InputSignalWithTransform|ModelSignal)$/.test(kind)) entry.inputs.add(member.name);
    if (kind === 'OutputEmitterRef') entry.outputs.add(member.name);
    if (kind === 'ModelSignal') entry.outputs.add(`${member.name}Change`);
  }
  for (const host of metadata.hostDirectives ?? []) {
    if (typeof host !== 'object') continue;
    const publicName = (forwarded) => forwarded.split(':').at(-1).trim();
    for (const input of host.inputs ?? []) entry.inputs.add(publicName(input));
    for (const output of host.outputs ?? []) entry.outputs.add(publicName(output));
  }
  directives.set(name, entry);
  return entry;
}
const all = [...exported.keys()].map(directive).filter(Boolean);
const bySelector = (test) => all.filter((entry) => entry.selectors.some(test));
const tagged = (tag) => bySelector((selector) => selector === tag)[0];
const attributed = (attribute) => bySelector((selector) => selector.includes(`[${attribute}]`))[0];

const commands = membersOf('FlowCommandMap');
const instance = membersOf('WireloomInstance');
const guards = membersOf('FlowGuards');
const styles = ['base', 'style'].map((name) => read(`packages/core/styles/${name}.css`)).join('\n');

/** Prose that names nothing to look up, and what it stands for. */
const prose = new Map([
  ['gestures on the input pipeline', () => exported.has('InputPipeline')],
  ['the connect gesture; its cancel', () => commands.has('connection.cancel')],
  ['the selection commands', () => commands.has('selection.set')],
  [
    'the inputs of the same name',
    () =>
      ['minZoom', 'maxZoom', 'translateExtent', 'paneDragThreshold'].every((name) =>
        tagged('wire-loom').inputs.has(name),
      ),
  ],
  ['built-in edge types, also exported', (row) => row.upstream.split(', ').every((name) => directive(name))],
  ['none', (row) => !tagged('wire-loom').inputs.has(row.upstream)],
  ['attributes of the element', () => true],
  ['`aria-label` on the element', () => true],
  ['projected content', () => true],
  [
    'fields of the edge',
    (row) => partsOf(row).props.every((name) => membersOf('Edge').has(name) || name === 'pathOptions'),
  ],
]);

/** `Component, Component: prop, prop` of the upstream column. */
function partsOf({ upstream }) {
  const [components, props] = upstream
    .replace(/^(svelte|vue): /, '')
    .split(': ')
    .map((part) => part.split(', '));
  return { components, props: props ?? [] };
}

/** The names of one cell that do not exist. */
function missing(row, group) {
  const { upstream } = row;
  const cell = row.angular === 'same' ? upstream : row.angular;
  if (group.id === 'node-fields' || group.id === 'edge-fields') {
    const type = group.id === 'node-fields' ? 'Node' : 'Edge';
    return cell.split(', ').filter((name) => !membersOf(type).has(name));
  }
  if (group.id === 'utils') return cell.split(', ').filter((name) => !exported.has(name));
  if (group.id === 'instance') return cell.split(', ').filter((name) => !instance.has(name));
  if (prose.has(cell)) return prose.get(cell)(row) ? [] : [cell];

  // The components a binding without a tag belongs to.
  const own = group.id === 'component-props' ? partsOf(row).components.map(directive).filter(Boolean) : [];
  const named = [...cell.matchAll(/<(?:svg:g )?([\w-]+)/g)]
    .map(([, tag]) => tagged(tag) ?? attributed(tag))
    .filter(Boolean);
  const targets = named.length > 0 && group.id !== 'components' ? named : own;
  if (group.id.startsWith('flow-') || targets.length === 0) targets.push(tagged('wire-loom'));

  const absent = [];
  let checked = 0;
  const need = (name, ok) => {
    checked++;
    if (!ok) absent.push(name);
  };
  if (/^inputs of the same name/.test(cell)) {
    for (const name of partsOf(row).props)
      need(name, targets.length > 0 && targets.every((target) => target.inputs.has(name)));
  }
  if (/^outputs of /.test(cell))
    need(
      cell,
      targets.every((target) => target.outputs.has('nodeDoubleClick')),
    );
  let rest = cell;
  const take = (pattern, check) => {
    rest = rest.replace(pattern, (match, ...groups) => {
      check(...groups);
      return ' ';
    });
  };
  take(/<ng-template (wl\w+)>/g, (name) => need(name, attributed(name)));
  take(/<svg:g (wl\w+)>/g, (name) => need(name, attributed(name)));
  take(/<([\w-]+)>/g, (tag) => need(`<${tag}>`, tagged(tag)));
  take(/\*(wl\w+)/g, (name) => need(name, attributed(name)));
  take(/\[(wl\w+)\]/g, (name) => need(name, attributed(name)));
  take(/\[\((\w+)\)\]/g, (name) =>
    need(
      name,
      targets.some((target) => target.inputs.has(name) && target.outputs.has(`${name}Change`)),
    ),
  );
  take(/\[(\w+)\]/g, (name) =>
    need(
      name,
      targets.some((target) => target.inputs.has(name)),
    ),
  );
  take(/(?<!\w)\((\w+)\)/g, (name) => {
    const click = name === 'click' && targets.length > 0;
    need(name, click || targets.some((target) => target.outputs.has(name)));
  });
  take(/\binject\((\w+)\)/g, (name) => need(name, exported.has(name)));
  take(/\bcommands\.(\w+)\(/g, (name) => need(name, membersOf('FlowCommandRunner').has(name)));
  take(/@wireloom\/([\w/]+)/g, (name) =>
    need(
      name,
      entryPoints.some((path) => path.replaceAll('\\', '/').endsWith(`packages/${name}/public-api.ts`)),
    ),
  );
  take(/`(--xy-[\w-]+)\*?`/g, (name) => need(name, styles.includes(name)));
  take(/`(\w+\.\w+)`/g, (name) =>
    need(
      name,
      commands.has(name) || (name.startsWith('pathOptions.') && membersOf('BezierPathOptions').has(name.split('.')[1])),
    ),
  );
  take(/`(\w+)`/g, (name) =>
    need(name, exported.has(name) || attributed(name) || guards.has(name) || name === 'pathOptions'),
  );
  take(/\b(\w+)\((?:[^()]*|[^()]*\([^()]*\)[^()]*)\)/g, (name) => {
    need(name, name === 'computed' ? exported.has('shallowEqual') : exported.has(name) || instance.has(name));
  });
  take(/\b(wl[A-Z]\w+)/g, (name) => need(name, attributed(name)));
  take(/\b(\w+) from the kernel/g, (name) => need(name, exported.has(name)));
  if (checked === 0)
    absent.push('nothing in this cell can be looked up; add it to `prose` in tools/build/check-contracts.mjs');
  return absent;
}

const { features } = await import(pathToFileURL(join(root, 'plan/manifest/features.mjs')).href);
let rows = 0;
for (const group of features) {
  for (const row of group.rows) {
    rows++;
    for (const name of missing(row, group)) {
      problems.push(`PARITY "${group.id}": ${row.upstream} is ${row.angular}, but ${name} does not exist`);
    }
  }
}

const { workPackages } = await loadManifest();
const files = ['kernel', 'primitives', 'core'].flatMap((name) =>
  readdirSync(join(root, 'packages', name), { recursive: true })
    .map((file) => `packages/${name}/${file.replaceAll('\\', '/')}`)
    .filter((file) => file.endsWith('.ts') && !file.includes('/node_modules/')),
);
const owned = (wp, file) => wp.owns.some((pattern) => matchesPattern(pattern, file));
const parts = workPackages.filter((wp) => wp.wave >= 2 && wp.wave <= 4);
for (const wp of parts) {
  for (const pattern of wp.owns.filter((candidate) => candidate.startsWith('packages/'))) {
    const inside = files.filter((file) => matchesPattern(pattern, file) && !file.endsWith('.spec.ts'));
    const barrel = inside.find((file) => /\/(index|public-api)\.ts$/.test(file));
    if (!barrel) problems.push(`${wp.id}: no barrel in ${pattern}`);
    else if (inside.length === 1 && !/^export .*from '/m.test(read(barrel)))
      problems.push(`${wp.id}: no stub in ${pattern}`);
  }
  if (process.argv.includes('--list')) {
    console.log(
      `${wp.id}\n${files
        .filter((file) => owned(wp, file))
        .map((file) => `  ${file}`)
        .join('\n')}`,
    );
  }
}
// A stub says who builds it. That one has to own the file.
for (const file of files) {
  for (const [, id] of read(file).matchAll(/(?:notImplemented\('|Not implemented yet: |Stub of )(WP-\d{3})/g)) {
    const wp = workPackages.find((candidate) => candidate.id === id);
    if (!/\.spec\.ts$/.test(file) && !(wp && owned(wp, file)))
      problems.push(`${file} is a stub of ${id}, which does not own it`);
  }
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `contracts: ${problem}`).join('\n'));
  process.exit(1);
}
console.log(`contracts: ${rows} rows of the parity matrix and the stubs of ${parts.length} work packages hold.`);
