// The promises of the kernel vocabulary (WP-006) that neither the compiler nor a unit test can see:
// every type and field name of plan/PARITY.md resolves in the public API, every wave 1 kernel work
// package has its stub files inside its own paths, and the package needs nothing at run time.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { loadManifest, matchesPattern } from '../plan/lib.mjs';
import { root } from './run.mjs';

const read = (file) => readFileSync(join(root, file), 'utf8');
const problems = [];

const entry = join(root, 'packages/kernel/src/public-api.ts');
const program = ts.createProgram([entry], {
  lib: ['lib.es2022.d.ts'],
  types: [],
  strict: true,
  noEmit: true,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
});
const checker = program.getTypeChecker();
const exported = new Map(
  checker
    .getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(entry)))
    .map((symbol) => [symbol.name, symbol]),
);

/** The backticked names in the first column of the table below a heading of PARITY.md. */
function parityNames(heading) {
  const section = read('plan/PARITY.md')
    .split(/^## /m)
    .find((part) => part.startsWith(heading));
  if (!section) throw new Error(`plan/PARITY.md has no section "${heading}"`);
  return [...section.matchAll(/^\| `([^`]+)` \|/gm)].flatMap(([, names]) => names.split(', '));
}

const names = parityNames('Utilities, enums and types');
for (const name of names) if (!exported.has(name)) problems.push(`PARITY lists ${name}; the kernel does not export it`);

for (const type of ['Node', 'Edge']) {
  const symbol = exported.get(type);
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  const properties = new Set(
    checker
      .getDeclaredTypeOfSymbol(target)
      .getProperties()
      .map((p) => p.name),
  );
  for (const field of parityNames(`${type} object fields`)) {
    if (!properties.has(field)) problems.push(`PARITY lists the ${type} field ${field}; the type has none`);
  }
}

const { workPackages } = await loadManifest();
const stubs = JSON.parse(read('packages/kernel/src/stubs.json'));
for (const wp of workPackages.filter((candidate) => candidate.kind === 'kernel' && candidate.wave === 1)) {
  if (!stubs[wp.id]?.length) problems.push(`stubs.json names no stub file for ${wp.id}`);
  for (const file of stubs[wp.id] ?? []) {
    const path = `packages/kernel/src/lib/${file}`;
    if (!wp.owns.some((pattern) => matchesPattern(pattern, path))) problems.push(`${wp.id} does not own ${path}`);
    // A stub spec goes away with the stubs; any other listed file stays.
    else if (!file.endsWith('stubs.spec.ts') && !existsSync(join(root, path))) problems.push(`${path} is missing`);
  }
}

const manifest = JSON.parse(read('packages/kernel/package.json'));
for (const kind of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
  if (Object.keys(manifest[kind] ?? {}).length > 0) problems.push(`the kernel must have no ${kind}`);
}
const config = ts.readConfigFile(join(root, 'packages/kernel/tsconfig.lib.json'), ts.sys.readFile).config;
if (config.compilerOptions.lib.some((lib) => /dom/i.test(lib)))
  problems.push('the kernel must not load the DOM library');

if (problems.length > 0) {
  console.error(problems.map((problem) => `kernel: ${problem}`).join('\n'));
  process.exit(1);
}
console.log(`kernel: ${names.length} upstream names, every node and edge field and every stub list hold.`);
