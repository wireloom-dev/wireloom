import { APP_ID } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { LinearIndex, provideWireloom, withSpatialIndex, type SpatialIndexFactory } from '@wireloom/core';
import { Large } from './large-page.test-d';
import { dynamicRTree, hierarchicalGrid, packedRTree } from './public-api';

/* In a file of its own: after a server render, a flow in the same file is not measured any more. */

const serve = async (index: SpatialIndexFactory): Promise<string> => {
  // The server render replaces the global `Node` of the page.
  const BrowserNode = globalThis.Node;
  const providers = [
    provideServerRendering(),
    { provide: APP_ID, useValue: 's' },
    provideWireloom(withSpatialIndex(index)),
  ];
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(Large, { providers }, context),
    { document: '<html><head></head><body><app-large></app-large></body></html>', url: '/' },
  );
  globalThis.Node = BrowserNode;
  return html;
};

it.each([
  ['packedRTree', packedRTree],
  ['dynamicRTree', dynamicRTree],
  ['hierarchicalGrid', hierarchicalGrid],
] as const)('%s renders on the server what the reference does', async (_, factory) => {
  const html = await serve(factory);
  expect(html).toContain('data-id="x0"');
  expect(html).toBe(await serve(() => new LinearIndex()));
});
