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

if (isMainModule(import.meta.url)) {
  app.listen(process.env['PORT'] ?? 4311);
}

/** Request handler used by the Angular dev server. */
export const reqHandler = createNodeRequestHandler(app);
