/**
 * Reaches what the upstream package ships but does not export: its published `src` directory and
 * its own d3 dependencies, both resolved from the installed, pinned `@xyflow/system`. Nothing here
 * adds a dependency or reads the upstream checkout.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const manifest = createRequire(import.meta.url).resolve('@xyflow/system/package.json');
const fromSystem = createRequire(manifest);

/** A module of the published sources of `@xyflow/system`, e.g. `xydrag/utils.ts`. */
export async function systemSource<Module>(file: string): Promise<Module> {
  const path = join(dirname(manifest), 'src', file).replaceAll('\\', '/');
  return (await import(/* @vite-ignore */ path)) as Module;
}

/** A dependency of `@xyflow/system`, in the very version upstream runs with. */
export async function systemDependency<Module>(name: string): Promise<Module> {
  return (await import(/* @vite-ignore */ pathToFileURL(fromSystem.resolve(name)).href)) as Module;
}
