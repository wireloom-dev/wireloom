// Serves the built applications from one origin: /wireloom/, /react-flow/ and /wireloom-features/.
//   node server.mjs <port>
// tools/build/serve.mjs is not enough: without the two isolation headers the clock of the page is too coarse
// (0.1 ms) for frames of a millisecond.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const dist = join(import.meta.dirname, '../../dist');
const roots = {
  wireloom: join(dist, 'bench/browser'),
  'react-flow': join(dist, 'bench-react'),
  'wireloom-features': join(dist, 'bench-features/browser'),
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const [, library = '', ...rest] = normalize(decodeURIComponent(pathname)).split(sep);
  const root = Object.hasOwn(roots, library) ? roots[library] : undefined;
  const file = root && join(root, rest.join(sep) || 'index.html');
  if (!file?.startsWith(root + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    // The root answers, so Playwright knows that the server is up.
    response.writeHead(pathname === '/' ? 200 : 404).end();
    return;
  }
  response.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-embedder-policy': 'require-corp',
  });
  createReadStream(file).pipe(response);
}).listen(Number(process.argv[2]), 'localhost');
