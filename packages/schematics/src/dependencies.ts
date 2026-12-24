import type { Tree } from './host';
import { isObject, readJsonFile, type JsonObject } from './json-file';

const SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies'];

/** The manifest of the installed core package, which knows its own version and that of the primitives. */
function installedCore(tree: Tree): JsonObject {
  const path = 'node_modules/@wireloom/core/package.json';
  const value: unknown = JSON.parse(tree.read(path)?.toString() ?? 'null');
  return isObject(value) ? value : {};
}

function rangeOf(tree: Tree, name: string): string | undefined {
  const core = installedCore(tree);
  if (name === '@wireloom/core') {
    return typeof core['version'] === 'string' ? `^${core['version']}` : undefined;
  }
  const dependencies = isObject(core['dependencies']) ? core['dependencies'] : {};
  const range = dependencies[name];
  return typeof range === 'string' ? range : undefined;
}

/**
 * Lists packages of the library in `package.json`, where they are missing.
 *
 * @returns the names that were added
 */
export function addDependencies(tree: Tree, names: readonly string[]): string[] {
  const byHand = `Add ${names.join(' and ')} to the dependencies of package.json by hand.`;
  const manifest = readJsonFile(tree, 'package.json', byHand);
  const listed = (name: string): boolean =>
    SECTIONS.some((section) => {
      const entries = manifest.value[section];
      return isObject(entries) && name in entries;
    });
  const missing = names.filter((name) => !listed(name));
  if (missing.length === 0) return missing;
  const dependencies = manifest.value['dependencies'] ?? {};
  if (!isObject(dependencies)) throw new Error(`The dependencies of package.json are not an object. ${byHand}`);
  for (const name of missing) {
    const range = rangeOf(tree, name);
    if (range === undefined) throw new Error(`The version of ${name} could not be found. ${byHand}`);
    dependencies[name] = range;
  }
  // Sorted, as the package managers write them.
  manifest.value['dependencies'] = Object.fromEntries(
    Object.entries(dependencies).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  manifest.save();
  return missing;
}
