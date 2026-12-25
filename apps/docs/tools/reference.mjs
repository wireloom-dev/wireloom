// The API reference, one page per entry point. Signatures come from the goldens in api/, the words come from
// the TSDoc of the built declarations, and the two have to name the same exports. It needs `pnpm build:libs`.
//   node apps/docs/tools/reference.mjs    fails on an export without TSDoc or missing from its golden
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** @returns the TypeScript compiler of the workspace, resolved from its root so no bundler takes it in. */
const compiler = (workspace) => createRequire(join(workspace, 'package.json'))('typescript');

/** `{ name: signature }` of the declarations an API golden records, and the names it only re-exports. */
export function readGolden(ts, markdown) {
  const block = /```ts\r?\n([\s\S]*?)\r?\n```/.exec(markdown)?.[1] ?? '';
  const file = ts.createSourceFile('golden.d.ts', block, ts.ScriptTarget.Latest, true);
  const local = new Map();
  const exported = new Map();
  const add = (name, node) => {
    // `ɵ` members belong to the compiler.
    const text = node
      .getText(file)
      .split(/\r?\n/)
      .filter((line) => !/ɵ|^\s*\/\//.test(line))
      .join('\n');
    local.set(name, local.has(name) ? `${local.get(name)}\n${text}` : text);
    if (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) exported.set(name, name);
  };
  for (const statement of file.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) add(declaration.name.getText(file), statement);
    } else if (ts.isExportDeclaration(statement)) {
      for (const { name, propertyName } of statement.exportClause?.elements ?? []) {
        exported.set(name.text, (propertyName ?? name).text);
      }
    } else if (statement.name) {
      add(statement.name.text, statement);
    }
  }
  return new Map([...exported].map(([name, from]) => [name, local.get(from)]));
}

/** The members of the entries that are documented on their own: those of a class, an interface or an object type. */
function membersOf(ts, checker, declaration) {
  const node = ts.isTypeAliasDeclaration(declaration) ? declaration.type : declaration;
  const members = node.members;
  if (!members) return [];
  const found = [];
  for (const member of members) {
    const name = member.name?.getText();
    if (!name || name.startsWith('ɵ') || ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Private) continue;
    const symbol = checker.getSymbolAtLocation(member.name);
    const doc = symbol ? ts.displayPartsToString(symbol.getDocumentationComment(checker)) : '';
    if (doc && !found.some((other) => other.name === name)) found.push({ name, doc });
  }
  return found;
}

function kindOf(ts, declaration) {
  if (ts.isClassDeclaration(declaration)) return 'class';
  if (ts.isInterfaceDeclaration(declaration)) return 'interface';
  if (ts.isTypeAliasDeclaration(declaration)) return 'type';
  if (ts.isFunctionDeclaration(declaration)) return 'function';
  return 'const';
}

/**
 * The reference of every entry point of the built packages.
 *
 * @param root the workspace, with `dist/` built
 * @param toolchain the workspace whose TypeScript is used
 * @returns `{ entries: [{ id, specifier, symbols }], problems }`; a problem is one sentence
 */
export async function buildReference(root, toolchain = root) {
  const ts = compiler(toolchain);
  const { entryPoints } = await import(pathToFileURL(join(root, 'tools/build/packages.mjs')).href);
  const points = entryPoints();
  const specifierOf = (entry) =>
    `@wireloom/${entry.pkg}${entry.id === entry.pkg ? '' : `/${entry.id.slice(entry.pkg.length + 1)}`}`;
  const program = ts.createProgram(
    points.map((entry) => entry.types),
    {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.Preserve,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      skipLibCheck: true,
      types: [],
      paths: Object.fromEntries(points.map((entry) => [specifierOf(entry), [entry.types]])),
    },
  );
  const checker = program.getTypeChecker();
  const problems = [];
  const resolve = (symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  const exportsOf = (entry) => {
    const module = checker.getSymbolAtLocation(program.getSourceFile(entry.types.replaceAll('\\', '/')));
    return checker.getExportsOfModule(module).filter((symbol) => !symbol.name.startsWith('ɵ'));
  };
  // The first entry point, in layer order, that exports a symbol is where it is explained.
  const homes = new Map();
  for (const entry of points) {
    for (const symbol of exportsOf(entry)) if (!homes.has(resolve(symbol))) homes.set(resolve(symbol), entry.id);
  }
  const entries = points.flatMap((entry) => {
    const specifier = specifierOf(entry);
    const goldenFile = join(root, 'api', `${entry.id}.api.md`);
    const golden = existsSync(goldenFile) ? readFileSync(goldenFile, 'utf8') : '';
    if (!golden) problems.push(`${specifier}: there is no api/${entry.id}.api.md.`);
    else if (/\/\/ \(undocumented\)\r?\n(?![^\n]*ɵ)/.test(golden)) {
      problems.push(`${specifier}: api/${entry.id}.api.md marks something as (undocumented).`);
    }
    const signatures = readGolden(ts, golden);
    const symbols = exportsOf(entry)
      .map((exported) => {
        const symbol = resolve(exported);
        const declaration = symbol.declarations?.[0];
        const signature = signatures.get(exported.name);
        const kind = declaration ? kindOf(ts, declaration) : 'const';
        const home = homes.get(symbol);
        // A golden records nothing for what an entry point only passes on from another one.
        if (signature === undefined && home !== entry.id) {
          return { name: exported.name, kind, doc: '', tags: [], signature: '', from: home, members: [] };
        }
        const doc = ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim();
        if (!doc) problems.push(`${specifier}: ${exported.name} has no TSDoc.`);
        if (signature === undefined) problems.push(`${specifier}: ${exported.name} is not in its golden.`);
        const tags = symbol.getJsDocTags(checker).map((tag) => ({
          name: tag.name,
          text: ts.displayPartsToString(tag.text),
        }));
        return {
          name: exported.name,
          kind,
          doc,
          tags,
          signature: signature ?? '',
          from: '',
          members: declaration ? membersOf(ts, checker, declaration) : [],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const name of signatures.keys()) {
      // Exports with this letter are for the other packages, and not in the reference.
      if (!name.startsWith('ɵ') && !symbols.some((symbol) => symbol.name === name)) {
        problems.push(`${specifier}: ${name} is in the golden and not exported by the build.`);
      }
    }
    // An extension that is not written yet has a package and no page.
    return symbols.length > 0 ? [{ id: entry.id, specifier, symbols }] : [];
  });
  return { entries, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { entries, problems } = await buildReference(process.cwd());
  if (problems.length > 0) {
    console.error(problems.map((problem) => `reference: ${problem}`).join('\n'));
    process.exit(1);
  }
  const count = entries.reduce((sum, entry) => sum + entry.symbols.length, 0);
  console.log(`reference: ${String(count)} exports of ${String(entries.length)} entry points, all documented.`);
}
