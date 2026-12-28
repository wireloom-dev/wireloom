// The extension packages (docs/architecture/overview.md#packages) and what their manifests declare.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every package of the extension layer, `@wireloom/<name>` in `packages/<name>`. */
export const EXTENSIONS = ['plugins', 'layout', 'routing', 'renderers', 'compute', 'collab', 'devtools', 'elements'];

/**
 * What an extension package says it uses.
 *
 * @param root the workspace
 * @param name the package, such as `layout`
 * @returns `{ entries, uses, optional, libraries }`: the names of its entry points, of its peers and dependencies, of
 *   the peers an application may leave out, and of the peers that are neither Angular nor a package of this repository
 */
export function readExtension(root, name) {
  const manifest = JSON.parse(readFileSync(join(root, 'packages', name, 'package.json'), 'utf8'));
  const peers = Object.keys(manifest.peerDependencies ?? {});
  return {
    entries: new Set(Object.keys(manifest.exports ?? {}).map((path) => `@wireloom/${name}${path.slice(1)}`)),
    uses: new Set(Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })),
    optional: new Set(peers.filter((peer) => manifest.peerDependenciesMeta?.[peer]?.optional)),
    libraries: new Set(peers.filter((peer) => !/^@(angular|wireloom)\//.test(peer))),
  };
}
