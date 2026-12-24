// The entry points of the built publishable packages, read from their manifests in dist/.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXTENSIONS } from './extensions.mjs';
import { root } from './run.mjs';

export const PACKAGES = ['kernel', 'primitives', 'core', ...EXTENSIONS];

/** `[{ pkg, id, types, module }]`: one per TypeScript entry point; `id` is a file-name safe name. */
export function entryPoints() {
  return PACKAGES.flatMap((pkg) => {
    const dist = join(root, 'dist', pkg);
    const manifest = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'));
    return Object.entries(manifest.exports)
      .filter(([, target]) => target.types)
      .map(([subpath, target]) => ({
        pkg,
        id: subpath === '.' ? pkg : `${pkg}-${subpath.slice(2).replaceAll('/', '-')}`,
        types: join(dist, target.types),
        module: join(dist, target.default),
      }));
  });
}
