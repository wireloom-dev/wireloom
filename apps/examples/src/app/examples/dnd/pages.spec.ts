// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console. Against the built packages, as an application.
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import DragAndDrop from './drag-and-drop/drag-and-drop';

it('drag-and-drop: renders on the server without a preview, and hydrates silently', async () => {
  const written: unknown[][] = [];
  for (const method of ['error', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation((...line: unknown[]) => void written.push(line));
  }
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(DragAndDrop, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-drag-and-drop></app-drag-and-drop></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="start"');
  expect(html).not.toContain('wl-drag-preview');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const app = await bootstrapApplication(DragAndDrop, { providers });
  await app.whenStable();
  app.destroy();
  document.body.replaceChildren();
  // The server renders into the same window here, so the browser finds the event replay taken (NG0511).
  expect(written.filter(([line]) => !String(line).startsWith('NG0511'))).toEqual([]);
  vi.restoreAllMocks();
});
