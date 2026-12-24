// Backgrounds in a real browser: what is laid out, what is painted and what hydration keeps.
import { APP_ID, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { testNode } from '../../primitives/src/lib/testing-internal';
import { Background } from './public-api';

/** The stylesheets in the order an application loads them. */
@Component({
  selector: 'app-styles',
  template: '',
  styleUrls: ['../../primitives/styles/primitives.css', '../styles/style.css'],
  encapsulation: ViewEncapsulation.None,
})
class Styles {}

/** Two flows without an id, one with a fine grid over a coarse one. */
@Component({
  selector: 'app-root',
  imports: [Background, Styles, Wireloom],
  template: `
    <app-styles />
    <wire-loom style="width: 600px; height: 400px" [nodes]="nodes">
      <wl-background />
    </wire-loom>
    <wire-loom style="width: 600px; height: 400px" [nodes]="nodes" [defaultViewport]="{ x: 7, y: 9, zoom: 2 }">
      <wl-background id="fine" variant="lines" gap="10" />
      <wl-background id="coarse" variant="cross" gap="100" color="rgb(1, 2, 3)" bgColor="rgb(4, 5, 6)" />
    </wire-loom>
  `,
})
class Page {
  protected readonly nodes = [testNode('a', 0, 0)];
}

it('is painted as the server has sent it, and hydration changes nothing of it', async () => {
  const all = [provideClientHydration(), { provide: APP_ID, useValue: 'backgrounds' }];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Page, { providers: [provideServerRendering(), ...all] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const elements = () => [...document.querySelectorAll('wl-background, wl-background *')];
  const written = () => [...document.querySelectorAll('wl-background')].map((background) => background.innerHTML);
  const server = elements();
  const sent = written();
  const ids = () => [...document.querySelectorAll('pattern')].map(({ id }) => id);
  const sentIds = ids();
  expect(new Set(sentIds).size).toBe(3);
  const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
  const app = await bootstrapApplication(Page, { providers: all });
  await app.whenStable();
  for (const spy of reported) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }

  expect(elements()).toHaveLength(server.length);
  expect(elements().filter((element, index) => element !== server[index])).toEqual([]);
  expect(written().map((content) => content.replace(/<!--.*?-->/g, ''))).toEqual(
    sent.map((content) => content.replace(/<!--.*?-->/g, '')),
  );
  expect(ids()).toEqual(sentIds);

  const one = (parent: ParentNode, selector: string): Element => {
    const found = parent.querySelector(selector);
    if (!found) throw new Error(`Nothing matches "${selector}"`);
    return found;
  };
  const backgrounds = [...document.querySelectorAll('wl-background')];
  expect(backgrounds).toHaveLength(3);
  for (const background of backgrounds) {
    const { width, height } = one(background, 'rect').getBoundingClientRect();
    expect([width, height]).toEqual([600, 400]);
    const pattern = one(background, 'pattern') as SVGPatternElement;
    expect(pattern.patternUnits.baseVal).toBe(SVGUnitTypes.SVG_UNIT_TYPE_USERSPACEONUSE);
    expect(pattern.patternTransform.baseVal.length).toBe(1);
    expect(getComputedStyle(background).zIndex).toBe('-1');
  }
  const fine = one(document, 'wl-background:has([id$="fine"])');
  const coarse = one(document, 'wl-background:has([id$="coarse"])');
  expect(getComputedStyle(one(coarse, 'path')).stroke).toBe('rgb(1, 2, 3)');
  expect(getComputedStyle(coarse).backgroundColor).toBe('rgb(4, 5, 6)');
  expect(getComputedStyle(fine).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  app.destroy();
});
