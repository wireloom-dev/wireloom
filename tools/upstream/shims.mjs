// Import shims: a vendored spec that imports engine source gets the kernel instead.
// shims.json maps the upstream module (path without extension) to the names it hands on.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';

export const KERNEL = '@wireloom/kernel';
const PACKAGES_A_SPEC_MAY_IMPORT = ['@playwright/test'];

export const readShimTable = () => JSON.parse(readFileSync(new URL('shims.json', import.meta.url), 'utf8'));

/** `[{ specifier, names }]`; `names` is null when the import takes more than a list of names. */
export function importsOf(path, code) {
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest);
  const found = [];
  const visit = (node) => {
    const named = (list) => list.elements.map((element) => (element.propertyName ?? element.name).text);
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const onlyNames = !clause?.name && bindings && ts.isNamedImports(bindings);
      found.push({ specifier: node.moduleSpecifier.text, names: onlyNames ? named(bindings) : null });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const onlyNames = node.exportClause && ts.isNamedExports(node.exportClause);
      found.push({ specifier: node.moduleSpecifier.text, names: onlyNames ? named(node.exportClause) : null });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === 'require')
    ) {
      const [argument] = node.arguments;
      const specifier = argument && ts.isStringLiteralLike(argument) ? argument.text : '(computed)';
      found.push({ specifier, names: null });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      found.push({ specifier: node.argument.literal.text, names: null });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/**
 * The shims the specs need, as `path -> contents`. `specs` is `path -> contents` with upstream paths.
 * Throws, with every problem in the message, when the table does not cover an import.
 */
export function createShims(specs, table) {
  const problems = [];
  const needed = new Set();
  const directory = 'tests/playwright/e2e/';
  for (const [path, contents] of specs) {
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue;
    for (const { specifier, names } of importsOf(path, contents.toString())) {
      if (!specifier.startsWith('.')) {
        if (!PACKAGES_A_SPEC_MAY_IMPORT.includes(specifier)) problems.push(`${path} imports "${specifier}"`);
        continue;
      }
      const target = posix.join(posix.dirname(path), specifier).replace(/\.[cm]?[jt]sx?$/, '');
      if (target.startsWith(directory)) continue;
      const covered = Object.hasOwn(table, target) ? table[target] : undefined;
      if (!covered) {
        problems.push(`${path} imports "${specifier}" (${target})`);
      } else if (!names || names.some((name) => !covered.includes(name))) {
        problems.push(`${path} imports ${names ? names.join(', ') : 'a whole module'} from ${target}`);
      } else {
        needed.add(target);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`tools/upstream/shims.json does not cover:\n${problems.map((line) => `  ${line}`).join('\n')}`);
  }
  return new Map(
    [...needed].sort().map((target) => [`${target}.ts`, table[target].map((name) => shimLine(name)).join('')]),
  );
}

const shimLine = (name) => `export { ${name} } from "${KERNEL}";\n`;

/** True when a file holds nothing but the lines of a shim. */
export const isShim = (text) => /^(?:export \{ \w+ \} from "@wireloom\/kernel";\n)+$/.test(text);
