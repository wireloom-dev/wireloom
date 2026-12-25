import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.static(join(import.meta.dirname, '../browser'), { maxAge: '1y', index: false, redirect: false }));

app.use((request, response, next) => {
  angularApp
    .handle(request)
    .then((result) => {
      if (!result) next();
      return result ? writeResponseToNodeResponse(result, response) : undefined;
    })
    .catch(next);
});

// An address without a page, as a static host answers it: with the page that says so.
app.use((_request, response, next) => {
  response.status(404).sendFile('404/index.html', { root: join(import.meta.dirname, '../browser') }, (error) => {
    if (error) next();
  });
});

if (isMainModule(import.meta.url)) {
  app.listen(process.env['PORT'] ?? 4203);
}

/** Request handler used by the Angular dev server. */
export const reqHandler = createNodeRequestHandler(app);
