// The site as files, for GitHub Pages or any other host without a server.
//   node apps/docs/tools/pages.mjs [/name-of-the-repository/]
// The libraries have to be built. The result is dist/pages/browser.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = `/${(process.argv[2] ?? '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const out = 'dist/pages/browser';

const run = (command) => {
  const { status } = spawnSync(command, { shell: true, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
};
run('node tools/examples/generate.mjs');
run('node apps/docs/tools/content.mjs --search');
run(`pnpm exec ng build docs --configuration pages --base-href ${base}`);

// What GitHub shows for an address without a page, and the file that tells it to leave the others as they are.
copyFileSync(join(out, '404/index.html'), join(out, '404.html'));
rmSync(join(out, 'index.csr.html'), { force: true });
writeFileSync(join(out, '.nojekyll'), '');

/** Every link and every file a page asks for has to be there, at an address below the base. */
const pages = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.html'));
const missing = new Set();
for (const page of pages) {
  const html = readFileSync(join(out, page), 'utf8').replace(/<code>[\s\S]*?<\/code>/g, '');
  for (const [, address] of html.matchAll(/ (?:href|src)="([^"]*)"/g)) {
    const path = address.split(/[?#]/)[0];
    if (/^[a-z]+:/.test(address) || path === base) continue;
    const file = join(out, path);
    if (path.startsWith('/') || !(existsSync(join(file, 'index.html')) || /\.\w+$/.test(path) && existsSync(file))) {
      missing.add(`${page}: ${address}`);
    }
  }
}
if (missing.size > 0) {
  console.error(`pages: ${String(missing.size)} links lead nowhere:\n${[...missing].slice(0, 20).join('\n')}`);
  process.exit(1);
}
console.log(`pages: ${String(pages.length)} pages below ${base}, and every link leads somewhere.`);
