// Fails on a circular import among the sources of the packages (type-only imports do not count).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RELATIVE = /^\s*(?:import|export)(?!\s+type\b)(?:[^'";]*?\bfrom)?\s*['"](\.[^'"]*)['"]/gm;

/** The first import cycle below `directory` as a list of files, or null. */
export function findCycle(directory) {
  const resolveImport = (from, specifier) => {
    const base = resolve(dirname(from), specifier.replace(/\.js$/, ''));
    return [`${base}.ts`, join(base, 'index.ts')].find((candidate) => existsSync(candidate));
  };
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.parentPath.includes('node_modules'))
    .map((entry) => resolve(entry.parentPath, entry.name));
  const state = new Map();
  const stack = [];
  const visit = (file) => {
    if (state.get(file) === 'done') return null;
    if (state.get(file) === 'open') return [...stack.slice(stack.indexOf(file)), file];
    state.set(file, 'open');
    stack.push(file);
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(RELATIVE)) {
      const target = resolveImport(file, specifier);
      const cycle = target && visit(target);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(file, 'done');
    return null;
  };
  for (const file of files) {
    const cycle = visit(file);
    if (cycle) return cycle;
  }
  return null;
}

if (import.meta.filename === process.argv[1]) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const cycle = findCycle(join(root, 'packages'));
  if (cycle) {
    console.error(`cycles: ${cycle.map((file) => relative(root, file)).join(' -> ')}`);
    process.exit(1);
  }
  console.log('cycles: none.');
}
