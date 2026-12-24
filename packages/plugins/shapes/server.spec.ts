import { APP_ID } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { ServerPage } from './server-page.test-d';

/* In a file of its own: after a server render, a flow in the same file is not measured any more. */

it('renders the outline, the handles, the text and the edges on the server, at the size of the node', async () => {
  const providers = [provideServerRendering(), { provide: APP_ID, useValue: 's' }];
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(ServerPage, { providers }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const page = new DOMParser().parseFromString(html, 'text/html');
  const part = (id: string, selector: string) => page.querySelector(`[data-id="${id}"] ${selector}`);
  expect(part('p', '.wl-shape-outline')?.getAttribute('d')).toBe('M 40 0 L 160 0 L 120 80 L 0 80 Z');
  expect(part('i', 'svg')?.getAttribute('viewBox')).toBe('0 0 90 120');
  expect(part('i', 'wl-shape-node')?.getAttribute('style')).toContain('width: 90px');
  expect(part('n', '.wl-shape-outline')).not.toBeNull();
  expect(part('n', '.wl-shape-label')?.textContent).toBe('<i>kept as text</i>');
  expect(part('t', '[data-handleid="left"]')?.getAttribute('style')).toContain('left: 25%');
  expect(part('p', 'textarea')).toBeNull();
  // The edge starts at the right handle of the parallelogram and ends on the slanted side of the triangle.
  expect(page.querySelector('.angular-flow__edge-path')?.getAttribute('d')).toMatch(/^M ?16[0-9]/);
});
