import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Doc } from 'yjs';
import { LocalAwareness, CollabPresence, WlCollab } from './public-api';
import { Page } from './collab-page.test-d';

let doc = new Doc();
let own = new LocalAwareness(1);

@Component({
  selector: 'app-root',
  imports: [CollabPresence, WlCollab, Wireloom],
  template: `<wire-loom
    style="display: block; width: 800px; height: 600px"
    [wlCollab]="shared"
    [collabAwareness]="presence"
    [collabUser]="{ name: 'Ada' }"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><wl-collab-presence
  /></wire-loom>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {
  readonly shared = doc;
  readonly presence = own;
}

it('does nothing on the server, is hydrated without a mismatch, and shows where the others are at every zoom', async () => {
  const other = new LocalAwareness(2);
  own.connect(other);
  other.setLocalStateField('wireloom', {
    name: 'Ben',
    cursor: { x: 100, y: 50 },
    nodes: ['a'],
    edges: [],
    viewport: null,
  });
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(doc.getMap('wireloom').size).toBe(0);
  expect(own.getLocalState()).toEqual({});
  expect(html).not.toContain('wl-collab-cursor');
  expect(html).toContain('data-id="a"');

  // What the server had is not what the browser gets.
  doc = new Doc();
  own = new LocalAwareness(1);
  own.connect(other);
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const before = document.querySelector('[data-id="a"]');
  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(document.querySelector('[data-id="a"]')).toBe(before);
  expect(doc.getMap('wireloom').has('n:a')).toBe(true);
  await expect.poll(() => other.getStates().get(1)?.['wireloom']).toMatchObject({ name: 'Ada' });

  const tip = (): DOMRect | undefined => document.querySelector('.wl-collab-cursor')?.getBoundingClientRect();
  const viewport = document.querySelector('.angular-flow__viewport');
  const origin = (): DOMRect | undefined => viewport?.getBoundingClientRect();
  await expect.poll(tip).toBeDefined();
  expect((tip()?.x ?? 0) - (origin()?.x ?? 0)).toBeCloseTo(100, 0);
  expect((tip()?.y ?? 0) - (origin()?.y ?? 0)).toBeCloseTo(50, 0);

  // The picture lies over the node, and the node is what a click finds.
  const box = document.querySelector('[data-id="a"]')?.getBoundingClientRect();
  if (!box) throw new Error('No node.');
  const found = document.elementFromPoint(box.x + 2, box.y + 2);
  expect(found?.closest('.wl-collab')).toBeNull();
  const size = document.querySelector('.wl-collab-cursor svg')?.getBoundingClientRect().width;
  document
    .querySelector('.angular-flow__pane')
    ?.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -200, clientX: 300, clientY: 300, bubbles: true, cancelable: true }),
    );
  await expect.poll(() => new DOMMatrix(viewport ? getComputedStyle(viewport).transform : '').a).toBeGreaterThan(1.1);
  await settled();
  const zoom = new DOMMatrix(viewport ? getComputedStyle(viewport).transform : '').a;
  await expect.poll(() => Math.abs((tip()?.x ?? 0) - (origin()?.x ?? 0) - 100 * zoom)).toBeLessThan(1);
  expect(document.querySelector('.wl-collab-cursor svg')?.getBoundingClientRect().width).toBeCloseTo(size ?? 0, 0);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  expect(other.getStates().get(1)?.['wireloom']).toBeNull();
  errors.mockRestore();
  document.body.replaceChildren();
});
