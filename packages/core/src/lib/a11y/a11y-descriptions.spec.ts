import { Component, signal, viewChildren } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { defaultAriaLabelConfig, type Edge, type Node } from '@wireloom/kernel';
import { FLOW_OVERRIDES, FlowAnnouncer, WlFlow, provideWireloom, withMessages } from '@wireloom/primitives';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { render, renderOnServer, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

@Component({
  selector: 'app-page',
  imports: [Controls, MiniMap, Wireloom],
  template: `
    <wire-loom
      id="one"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [disableKeyboardA11y]="silent()"
      [ariaLabelConfig]="labels()"
    >
      <wl-controls /><wl-minimap />
    </wire-loom>
    <wire-loom id="two" />
  `,
})
class Page {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 200, 0)]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly silent = signal(false);
  readonly labels = signal({});
  readonly announcers = viewChildren(WlFlow, { read: FlowAnnouncer });
}

const keyboard =
  'Press enter or space to select a node. You can then use the arrow keys to move the node around. Press delete to remove it and escape to cancel.';
const withoutKeyboard = 'Press enter or space to select a node. Press delete to remove it and escape to cancel.';

async function open(providers: Parameters<typeof render>[1] = []) {
  const page = await render(Page, providers);
  const text = (kind: string, flow = 'one') =>
    page.host.querySelector(`#angular-flow__${kind}-${flow}`)?.textContent.trim();
  return { ...page, text };
}

describe('the descriptions of a flow', () => {
  it('say which keys work, and are what nodes and edges refer to', async () => {
    const { component, fixture, element, text } = await open();
    expect(text('node-desc')).toBe(keyboard);
    expect(text('edge-desc')).toBe(defaultAriaLabelConfig['edge.a11yDescription.default']);
    expect(element('.angular-flow__node').getAttribute('aria-describedby')).toBe('angular-flow__node-desc-one');
    expect(element('.angular-flow__edge').getAttribute('aria-describedby')).toBe('angular-flow__edge-desc-one');
    for (const kind of ['node-desc', 'edge-desc']) {
      expect(element(`#angular-flow__${kind}-one`).style.display).toBe('none');
      expect(text(kind, 'two')).toBe(text(kind));
    }
    component.silent.set(true);
    await fixture.whenStable();
    expect(text('node-desc')).toBe(withoutKeyboard);
  });

  it('have the keys of an ariaLabelConfig written for React Flow', async () => {
    const { component, fixture, text } = await open();
    component.labels.set({
      'node.a11yDescription.keyboardDisabled': 'with arrows',
      'node.a11yDescription.default': 'without arrows',
      'edge.a11yDescription.default': 'an edge',
    });
    await fixture.whenStable();
    expect([text('node-desc'), text('edge-desc')]).toEqual(['with arrows', 'an edge']);
    component.silent.set(true);
    await fixture.whenStable();
    expect(text('node-desc')).toBe('without arrows');
  });
});

describe('the live region of a flow', () => {
  it('shows what the announcer of that flow is told, and goes with disableKeyboardA11y', async () => {
    const { component, fixture, element, text } = await open();
    const region = element('#angular-flow__aria-live-one');
    expect([region.getAttribute('aria-live'), region.getAttribute('aria-atomic')]).toEqual(['assertive', 'true']);
    expect([region.style.position, region.style.width, region.style.overflow]).toEqual(['absolute', '1px', 'hidden']);
    expect(text('aria-live')).toBe('');
    component.announcers()[0]?.announce('Saved');
    await fixture.whenStable();
    expect([text('aria-live'), text('aria-live', 'two')]).toEqual(['Saved', '']);
    component.silent.set(true);
    await fixture.whenStable();
    expect([text('aria-live'), text('aria-live', 'two')]).toEqual([undefined, '']);
  });

  it('is empty where the application announces in its own way', async () => {
    const heard: string[] = [];
    class OwnAnnouncer extends FlowAnnouncer {
      override readonly messages = signal(defaultAriaLabelConfig).asReadonly();
      override readonly message = signal('').asReadonly();
      override announce(text: string): void {
        heard.push(text);
      }
    }
    const { component, fixture, text } = await open([
      { provide: FLOW_OVERRIDES, useValue: [{ provide: FlowAnnouncer, useClass: OwnAnnouncer }] },
    ]);
    component.announcers()[0]?.announce('Saved');
    await fixture.whenStable();
    expect(heard).toEqual(['Saved']);
    expect(text('aria-live')).toBe('');
  });

  it('is in the server HTML, empty, with the descriptions', async () => {
    const html = await renderOnServer(Page);
    expect(html).toMatch(/id="angular-flow__node-desc-one"[^>]*>\s*Press enter or space to select a node\. You can/);
    expect(html).toMatch(/id="angular-flow__edge-desc-one"[^>]*>\s*Press enter/);
    expect(html).toMatch(/id="angular-flow__aria-live-one"[^>]*>\s*<\/div>/);
  });
});

it('leaves none of the default texts when every message is replaced', async () => {
  const keys = Object.keys(defaultAriaLabelConfig) as (keyof typeof defaultAriaLabelConfig)[];
  const texts = keys.map((key) => defaultAriaLabelConfig[key]).filter((text) => typeof text === 'string');
  const found = (host: Element) => {
    const spoken = [host, ...host.querySelectorAll('*')].flatMap((element) => [
      ...['aria-label', 'title'].map((name) => element.getAttribute(name)?.trim()),
      ...[...element.childNodes].filter(({ nodeType }) => nodeType === 3).map(({ textContent }) => textContent?.trim()),
    ]);
    return texts.filter((text) => spoken.includes(text));
  };
  const before = await open();
  expect(found(before.host).length).toBeGreaterThan(5);
  before.fixture.destroy();

  TestBed.resetTestingModule();
  const replaced = Object.fromEntries(keys.map((key) => [key, `[${key}]`]));
  const { host, text } = await open([provideWireloom(withMessages(replaced))] as never);
  expect(found(host)).toEqual([]);
  expect(text('edge-desc')).toBe('[edge.a11yDescription.default]');
});
