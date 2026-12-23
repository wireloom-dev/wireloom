// Fails when something we publish contains, imports or depends on xyflow or d3 code.
// A comment naming an upstream file (ported code must name it) is not a finding.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PACKAGES } from './packages.mjs';
import { root } from './run.mjs';

const BANNED = /^(@xyflow\/|d3$|d3-|d3\/)/;
const SPECIFIER = /(?:\bfrom|\bimport|\bimport\(|\brequire\()\s*['"]([^'"]+)['"]/g;

/** Every finding below one built (or source) package directory. */
export function findUpstream(directory) {
  const findings = [];
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    if (file.name === 'package.json') {
      const manifest = JSON.parse(readFileSync(path, 'utf8'));
      for (const kind of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
        for (const name of Object.keys(manifest[kind] ?? {})) {
          if (BANNED.test(name)) findings.push(`${path}: ${kind} lists ${name}`);
        }
      }
    } else if (file.name.endsWith('.map')) {
      for (const source of JSON.parse(readFileSync(path, 'utf8')).sources ?? []) {
        if (/node_modules\/.*(@xyflow\/|\bd3-)/.test(source)) findings.push(`${path}: bundles ${source}`);
      }
    } else if (/\.(m?js|ts)$/.test(file.name)) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
      for (const [, specifier] of code.matchAll(SPECIFIER)) {
        if (BANNED.test(specifier)) findings.push(`${path}: imports ${specifier}`);
      }
    }
  }
  return findings;
}

if (import.meta.filename === process.argv[1]) {
  const findings = PACKAGES.flatMap((pkg) => {
    const dist = join(root, 'dist', pkg);
    if (!existsSync(dist)) return [`${dist} is missing; run pnpm build first`];
    return findUpstream(dist);
  });
  if (findings.length > 0) {
    console.error(findings.map((finding) => `upstream: ${relative(root, finding)}`).join('\n'));
    process.exit(1);
  }
  console.log(`upstream: ${PACKAGES.length} built packages contain no xyflow or d3 code.`);
}
