// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console. Against the built packages, as an application.
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import HelperLines from './helper-lines/helper-lines';

it('helper-lines: renders on the server without a guide, and hydrates silently', async () => {
  const written: unknown[][] = [];
  for (const method of ['error', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation((...line: unknown[]) => void written.push(line));
  }
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(HelperLines, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-helper-lines></app-helper-lines></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="title"');
  expect(html).not.toContain('class="wl-helper-lines"');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const app = await bootstrapApplication(HelperLines, { providers });
  await app.whenStable();
  app.destroy();
  document.body.replaceChildren();
  // The server renders into the same window here, so the browser finds the event replay taken (NG0511).
  expect(written.filter(([line]) => !String(line).startsWith('NG0511'))).toEqual([]);
  vi.restoreAllMocks();
});
