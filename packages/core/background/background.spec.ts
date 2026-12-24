import { Component, signal, type EnvironmentProviders } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideCssVarNamespacing } from '@angular/platform-browser';
import { Wireloom } from '@wireloom/core';
import type { BackgroundVariant, Node, Viewport } from '@wireloom/kernel';
import { RenderCounter, render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { Background } from './public-api';

const renders = new RenderCounter();

@Component({
  selector: 'app-page',
  imports: [Background, Wireloom],
  template: `
    <wire-loom id="flow" [nodes]="nodes" [(viewport)]="viewport">
      <wl-background
        id="0"
        class="mine"
        style="opacity: 0.5"
        [variant]="variant()"
        [gap]="gap()"
        [size]="size()"
        [offset]="offset()"
        [lineWidth]="lineWidth()"
        [color]="color()"
        [bgColor]="bgColor()"
        [patternClass]="patternClass()"
      />
    </wire-loom>
    {{ renders.count('page') }}
  `,
})
class Page {
  protected readonly renders = renders;
  readonly nodes: Node[] = [testNode('a', 0, 0)];
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly variant = signal<BackgroundVariant | undefined>(undefined);
  readonly gap = signal<number | [number, number] | undefined>(undefined);
  readonly size = signal<number | undefined>(undefined);
  readonly offset = signal<number | [number, number] | undefined>(undefined);
  readonly lineWidth = signal<number | undefined>(undefined);
  readonly color = signal<string | undefined>(undefined);
  readonly bgColor = signal<string | undefined>(undefined);
  readonly patternClass = signal<string | undefined>(undefined);
}

/** Two flows without an id, and one with two backgrounds. */
@Component({
  selector: 'app-root',
  imports: [Background, Wireloom],
  template: `
    <wire-loom><wl-background /></wire-loom>
    <wire-loom><wl-background /></wire-loom>
    <wire-loom id="d">
      <wl-background id="0" variant="lines" gap="10" />
      <wl-background id="1" variant="cross" gap="100" offset="2" size="8" lineWidth="2" />
    </wire-loom>
  `,
})
class Several {}

async function setup(providers: EnvironmentProviders[] = []) {
  TestBed.configureTestingModule({ providers });
  const page = await render(Page);
  const attributes = (selector: string) =>
    Object.fromEntries([...page.element(selector).attributes].map(({ name, value }) => [name, value]));
  return {
    ...page,
    attributes,
    background: () => page.element('wl-background'),
    pattern: () => attributes('wl-background pattern'),
  };
}

describe('<wl-background>', () => {
  it('has the svg, the pattern and the classes of upstream', async () => {
    const { attributes, background, element, pattern } = await setup();
    expect([...background().classList].sort()).toEqual(['angular-flow__background', 'angular-flow__container', 'mine']);
    expect(background().getAttribute('data-testid')).toBe('wl__background');
    expect(background().style.opacity).toBe('0.5');
    expect(element('wl-background > svg').namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(pattern()).toEqual({
      id: 'pattern-flow0',
      x: '0',
      y: '0',
      width: '20',
      height: '20',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'translate(-10,-10)',
    });
    expect(attributes('wl-background circle')).toEqual({
      cx: '0.5',
      cy: '0.5',
      r: '0.5',
      class: 'angular-flow__background-pattern dots',
    });
    expect(attributes('wl-background rect')).toMatchObject({
      width: '100%',
      height: '100%',
      fill: 'url(#pattern-flow0)',
    });
  });

  it('draws lines and crosses as paths', async () => {
    const { attributes, component, fixture, host } = await setup();
    component.variant.set('lines');
    await fixture.whenStable();
    expect(host.querySelector('circle')).toBeNull();
    expect(attributes('wl-background path')).toEqual({
      'stroke-width': '1',
      d: 'M10 0 V20 M0 10 H20',
      class: 'angular-flow__background-pattern lines',
    });
    component.variant.set('cross');
    component.lineWidth.set(3);
    component.patternClass.set('a b');
    await fixture.whenStable();
    expect(attributes('wl-background path')).toEqual({
      'stroke-width': '3',
      d: 'M3 0 V6 M0 3 H6',
      class: 'angular-flow__background-pattern a b cross',
    });
  });

  it('follows gap, offset and size', async () => {
    const { attributes, component, fixture, pattern } = await setup();
    component.gap.set(100);
    component.offset.set(2);
    component.size.set(4);
    await fixture.whenStable();
    expect(pattern()).toMatchObject({ width: '100', patternTransform: 'translate(-52,-52)' });
    expect(attributes('wl-background circle')).toMatchObject({ r: '2' });
    component.gap.set([100, 50]);
    component.offset.set([1, 2]);
    await fixture.whenStable();
    expect(pattern()).toMatchObject({ width: '100', height: '50', patternTransform: 'translate(-51,-27)' });
  });

  it('pans and zooms with the viewport', async () => {
    const { component, fixture, pattern } = await setup();
    component.viewport.set({ x: 45, y: -30, zoom: 2 });
    await fixture.whenStable();
    expect(pattern()).toMatchObject({
      x: '5',
      y: '-30',
      width: '40',
      height: '40',
      patternTransform: 'translate(-20,-20)',
    });
  });

  it('changes the place of the pattern and nothing else while the flow is panned', async () => {
    const { background, component, fixture } = await setup();
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(background(), { attributes: true, childList: true, characterData: true, subtree: true });
    renders.take();
    component.viewport.set({ x: 3, y: 4, zoom: 1 });
    await fixture.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();
    expect(changes.map(({ target, attributeName }) => `${target.nodeName} ${String(attributeName)}`).sort()).toEqual([
      'pattern x',
      'pattern y',
    ]);
    // The view that uses the component is not refreshed: the pan is read inside the component.
    expect(renders.take()).toEqual({ page: 1 });
  });

  it.each([
    ['as it is', []],
    ['with provideCssVarNamespacing()', [provideCssVarNamespacing('app')]],
  ])('sets the colours as the custom properties of upstream, %s', async (_, providers) => {
    const { background, component, fixture } = await setup(providers);
    const read = () =>
      ['--xy-background-pattern-color-props', '--xy-background-color-props'].map((name) =>
        background().style.getPropertyValue(name),
      );
    expect(read()).toEqual(['', '']);
    component.color.set('red');
    component.bgColor.set('blue');
    await fixture.whenStable();
    expect(read()).toEqual(['red', 'blue']);
    component.color.set(undefined);
    await fixture.whenStable();
    expect(read()).toEqual(['', 'blue']);
  });

  it('gives every flow and every background a pattern of its own', async () => {
    const { host } = await render(Several);
    const ids = [...host.querySelectorAll('pattern')].map(({ id }) => id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    expect(ids.slice(2)).toEqual(['pattern-d0', 'pattern-d1']);
    expect([...host.querySelectorAll('wl-background rect')].map((rect) => rect.getAttribute('fill'))).toEqual(
      ids.map((id) => `url(#${id})`),
    );
  });

  it('takes its numbers from attributes', async () => {
    const { element } = await render(Several);
    const last = element('#pattern-d1');
    expect(last.getAttribute('width')).toBe('100');
    expect(last.getAttribute('patternTransform')).toBe('translate(-6,-6)');
    expect(last.querySelector('path')?.getAttribute('d')).toBe('M4 0 V8 M0 4 H8');
    expect(last.querySelector('path')?.getAttribute('stroke-width')).toBe('2');
  });

  it('is in the HTML of the server, with the initial viewport', async () => {
    const html = await renderOnServer(Several);
    expect(html).toMatch(/<pattern[^>]* id="pattern-d0"/);
    expect(html).toContain('patternTransform="translate(-10,-10)"');
    expect(html).toContain('patternUnits="userSpaceOnUse"');
    expect(html).toContain('fill="url(#pattern-d1)"');
    const ids = [...html.matchAll(/<pattern[^>]*? id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(4);
  });
});
