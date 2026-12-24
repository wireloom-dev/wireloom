import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { shapeOutline, toShapeType } from './outlines';
import { Wireloom } from '@wireloom/core';
import { ServerPage, serverTemplate } from './server-page.test-d';

/** The same page with the styles of the kit, which say how large a handle is and where it stands. */
@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: serverTemplate,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Styled extends ServerPage {}

/** How far the middle of a handle on the screen is from where the outline of its node says it is. */
function offsets(page: ServerPage): number[] {
  return page.nodes().flatMap(({ id, type }) => {
    const node = document.querySelector<HTMLElement>(`.angular-flow__node[data-id="${id}"]`);
    if (!node) throw new Error('No node.');
    const box = node.getBoundingClientRect();
    return shapeOutline(toShapeType(type ?? ''), node.offsetWidth, node.offsetHeight).handles.map((anchor) => {
      const handle = node.querySelector(`[data-handleid="${anchor.side}"]`)?.getBoundingClientRect();
      if (!handle) throw new Error('No handle.');
      return Math.hypot(
        handle.x + handle.width / 2 - box.x - anchor.x,
        handle.y + handle.height / 2 - box.y - anchor.y,
      );
    });
  });
}

const edgeStart = () =>
  Number(
    document
      .querySelector('.angular-flow__edge-path')
      ?.getAttribute('d')
      ?.match(/-?[\d.]+/)?.[0],
  );

it('is hydrated without a mismatch, measures its handles on the outline, and can be edited', async () => {
  const providers = [provideClientHydration()];
  const warnings = vi.spyOn(console, 'warn');
  const errors = vi.spyOn(console, 'error');
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Styled, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const parts = () => [...document.querySelectorAll('wl-shape-node, .wl-shape-outline, wl-handle')];
  const served = parts();
  expect(served.length).toBeGreaterThan(8);

  const app = await bootstrapApplication(Styled, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(parts()).toEqual(served);
  served.forEach((element, index) => {
    expect(parts()[index]).toBe(element);
  });
  const page = app.components[0]?.instance as ServerPage;
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  // Half a pixel of rounding in each direction.
  for (const offset of offsets(page)) expect(offset).toBeLessThan(1);

  const before = edgeStart();
  page.nodes.update((nodes) => nodes.map((node) => (node.id === 'p' ? { ...node, width: 300, height: 60 } : node)));
  // The right handle of the parallelogram is 140 further to the right, and the edge follows.
  await expect.poll(edgeStart).toBeCloseTo(before + 140 + 5, -1);
  for (const offset of offsets(page)) expect(offset).toBeLessThan(1);

  const label = document.querySelector<HTMLElement>('[data-id="t"] .wl-shape-label');
  if (!label) throw new Error('No label.');
  const zoom = () => document.querySelector<HTMLElement>('.angular-flow__viewport')?.style.transform;
  const viewport = zoom();
  label.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, composed: true }));
  await settled();
  const field = document.querySelector<HTMLTextAreaElement>('[data-id="t"] textarea');
  expect(document.activeElement).toBe(field);
  expect(zoom()).toBe(viewport);
  if (!field) throw new Error('No field.');
  field.value = 'new <b>text</b>';
  field.dispatchEvent(new Event('input'));
  field.blur();
  await settled();
  expect(document.querySelector('[data-id="t"] textarea')).toBeNull();
  expect(page.nodes().find(({ id }) => id === 't')?.data['label']).toBe('new <b>text</b>');

  // A second application on the page gets Angular's NG0511 about event replay, which is not this flow.
  expect(warnings.mock.calls.flat().filter((text) => !String(text).startsWith('NG0511'))).toEqual([]);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  document.body.replaceChildren();
});
