// `?mode=library` is the library without a change, `?mode=xl` the prototype. The rest is in the two `app.ts`.
import { bootstrapApplication } from '@angular/platform-browser';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';
import './shared/page';
import { countScript } from './shared/script-time';

const query = new URLSearchParams(location.search);

async function start(): Promise<void> {
  if (query.get('mode') === 'xl') {
    const { XlApp } = await import('./xl/app');
    await bootstrapApplication(XlApp);
    return;
  }
  const { LibraryApp } = await import('./library/app');
  const below = Number(query.get('lod') ?? 0);
  await bootstrapApplication(LibraryApp, {
    providers: [provideCanvasEdgeLayer(below ? { levelOfDetail: { below } } : {})],
  });
}

countScript();
start().catch((error: unknown) => {
  console.error(error);
});
