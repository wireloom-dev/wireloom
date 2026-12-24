import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { violations, watchBrowserGlobals } from './app/server-guard';

watchBrowserGlobals();

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.static(join(import.meta.dirname, '../browser'), { maxAge: '1y', index: false, redirect: false }));

/** Renders a page to its end, and says in two headers how long it took and what it did that it must not. */
async function render(request: express.Request): Promise<Response | null> {
  const found: string[] = [];
  const start = performance.now();
  const page = await violations.run(found, async () => {
    const response = await angularApp.handle(request);
    return response && { response, body: await response.text() };
  });
  if (!page) return null;
  const { response, body } = page;
  const headers = new Headers(response.headers);
  headers.set('x-render-time', (performance.now() - start).toFixed(1));
  headers.set('x-violations', encodeURIComponent(JSON.stringify(found)));
  // A redirect has no body, and a response of its status must not get one.
  return new Response(body === '' ? null : body, { status: response.status, headers });
}

app.use((request, response, next) => {
  render(request)
    .then((result) => {
      if (!result) next();
      return result ? writeResponseToNodeResponse(result, response) : undefined;
    })
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  app.listen(process.env['PORT'] ?? 4201);
}

/** Request handler used by the Angular dev server. */
export const reqHandler = createNodeRequestHandler(app);
