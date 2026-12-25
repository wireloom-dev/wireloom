// The keys and the focus on markup of an application, through the listeners of the flow.
import { Component, inject, signal, viewChild, type EnvironmentProviders, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, Edge, Node } from '@wireloom/kernel';
import { provideWireloom, withChangeInterceptors, withDragModifiers, withKeymap, withMessages } from '../config';
import {
  EdgesState,
  FlowAnnouncer,
  FlowCommands,
  FlowEvents,
  FlowOptions,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import { WlEdgeView, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlNoKey } from '../input';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { WlPane } from '../pane';
import { WlNodesSelection } from '../selection';
import { createFlowInjector, gridNodes, render, renderOnServer, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';

@Component({
  selector: 'app-page',
  imports: [ShownNodes, WlEdgeView, WlEdgeLayer, WlFlow, WlNoKey, WlNodeView, WlNodesSelection, WlPane],
  template: `
    <div
      wlFlow
      [(appNodes)]="nodes"
      [disableKeyboardA11y]="silent()"
      [nodesFocusable]="focusable()"
      [nodesDraggable]="draggable()"
      [elementsSelectable]="selectable()"
      [snapToGrid]="snap()"
      [snapGrid]="[20, 30]"
      [nodeExtent]="extent()"
      [autoPanOnNodeFocus]="autoPan()"
      [multiSelectionKeyCode]="multi()"
      [controlled]="controlled()"
      [ariaLabelConfig]="labels()"
      (nodeChanges)="controlled() && nodes.set($event.applyTo(nodes()))"
    >
      <main wlPane>
        <svg wlEdgeLayer>
          @for (edge of edges; track edge.id) {
            <g wlEdgeView [id]="edge.id" [attr.id]="edge.id" tabindex="0"></g>
          }
        </svg>
        @for (node of nodes(); track node.id) {
          <article wlNodeView [id]="node.id" [attr.id]="node.id" tabindex="0">
            <input /><button>go</button
            ><select></select
            ><textarea></textarea>
            <div contenteditable="true"></div>
            <p wlNoKey tabindex="0"></p>
          </article>
        }
        @if (selection().boxActive()) {
          <section wlNodesSelection></section>
        }
      </main>
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([
    testNode('a', 0, 0),
    testNode('b', 200, 0),
    testNode('child', 10.6, 20.9, { parentId: 'b' }),
  ]);
  readonly edges: Edge[] = [
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'ba', source: 'b', target: 'a' },
  ];
  readonly silent = signal(false);
  readonly focusable = signal(true);
  readonly draggable = signal(true);
  readonly selectable = signal(true);
  readonly snap = signal(false);
  readonly autoPan = signal(true);
  readonly controlled = signal(false);
  readonly multi = signal<string | string[] | null>('Mod');
  readonly extent = signal<[[number, number], [number, number]]>([
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ]);
  readonly labels = signal({});
  readonly announcer = viewChild.required(WlFlow, { read: FlowAnnouncer });
  readonly commands = viewChild.required(WlFlow, { read: FlowCommands });
  readonly edgesState = viewChild.required(WlFlow, { read: EdgesState });
  readonly events = viewChild.required(WlFlow, { read: FlowEvents });
  readonly selection = viewChild.required(WlFlow, { read: SelectionState });
  readonly state = viewChild.required(WlFlow, { read: NodesState });
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
}

const says = (direction: string, x: number, y: number): string =>
  `Moved selected node ${direction}. New position, x: ${String(x)}, y: ${String(y)}`;

/** The page in the document, where the focus and the keys are real. */
async function open(providers: (Provider | EnvironmentProviders)[] = []) {
  const { component, element, fixture, host } = await render(Page, providers as Provider[]);
  document.body.append(host);
  onTestFinished(() => {
    host.remove();
  });
  const edges = signal<readonly Edge[]>(component.edges);
  component
    .edgesState()
    .connectArray({
      value: edges,
      initial: signal(undefined),
      write: (next) => {
        edges.set(next);
      },
    })
    .sync();
  component.viewport().setSize({ width: 800, height: 600 });
  const committed: CommittedTransaction[] = [];
  component.events().on('transaction', (transaction) => committed.push(transaction));
  await fixture.whenStable();
  committed.length = 0;
  /** Presses a chord where the focus is. Answers whether the browser was kept from using the key. */
  const press = async (chord: string): Promise<boolean> => {
    const keys = chord.split('+');
    const held = {
      ctrlKey: keys.includes('Control'),
      shiftKey: keys.includes('Shift'),
      bubbles: true,
      cancelable: true,
      composed: true,
    };
    const target = document.activeElement ?? document.body;
    const events = keys.map((key) => new KeyboardEvent('keydown', { key, code: key, ...held }));
    for (const event of events) target.dispatchEvent(event);
    for (const key of keys) target.dispatchEvent(new KeyboardEvent('keyup', { key, code: key, bubbles: true }));
    await fixture.whenStable();
    return events.at(-1)?.defaultPrevented ?? false;
  };
  return {
    page: component,
    fixture,
    element,
    committed,
    press,
    focus: async (selector: string): Promise<void> => {
      element(selector).focus();
      await fixture.whenStable();
    },
    focused: () => document.activeElement?.id ?? '',
    position: (id: string) => component.state().node(id)?.position,
    selected: () => [[...component.selection().nodeIds()], [...component.selection().edgeIds()]],
    said: () => component.announcer().message(),
  };
}

describe('Enter, Space and Escape', () => {
  it.each(['Enter', ' '])('select the node with the focus: %j', async (key) => {
    const { focus, press, selected, committed } = await open();
    await focus('#a');
    expect(await press(key)).toBe(true);
    expect(selected()).toEqual([['a'], []]);
    await focus('#b');
    await press(key);
    expect(selected()).toEqual([['b'], []]);
    expect(committed).toHaveLength(2);
  });

  it('select an edge and give up the nodes', async () => {
    const { focus, press, selected } = await open();
    await focus('#a');
    await press('Enter');
    await focus('#ab');
    await press('Enter');
    expect(selected()).toEqual([[], ['ab']]);
    await focus('#ba');
    await press(' ');
    expect(selected()).toEqual([[], ['ba']]);
  });

  it('add to the selection with the multi-selection key, whichever it is', async () => {
    const { page, fixture, focus, press, selected } = await open();
    await focus('#a');
    await press('Enter');
    await focus('#ab');
    await press('Control+Enter');
    expect(selected()).toEqual([['a'], ['ab']]);
    page.multi.set(['x', 'y']);
    await fixture.whenStable();
    await focus('#b');
    await press('y+Enter');
    expect(selected()).toEqual([['a', 'b'], ['ab']]);
    page.multi.set(null);
    await fixture.whenStable();
    await press('y+Enter');
    expect(selected()).toEqual([['a', 'b'], ['ab']]);
  });

  it('keep the others when the node is selected, and take it away with the multi-selection key', async () => {
    const { page, focus, press, selected, focused } = await open();
    page.selection().replace({ nodes: ['a', 'b'] });
    await focus('#a');
    await press('Enter');
    expect(selected()).toEqual([['a', 'b'], []]);
    await press('Control+Enter');
    expect(selected()).toEqual([['b'], []]);
    expect(focused()).toBe('');
  });

  it('deselect only the element with the focus, and take the focus from it', async () => {
    const { page, focus, press, selected, focused } = await open();
    page.selection().replace({ nodes: ['a', 'b'], edges: ['ab'] });
    await focus('#a');
    await press('Escape');
    expect(selected()).toEqual([['b'], ['ab']]);
    expect(focused()).toBe('');
    await focus('#ab');
    await press('Escape');
    expect(selected()).toEqual([['b'], []]);
    expect(focused()).toBe('');
    // Nothing to deselect: the key is for whoever wants it.
    await focus('#a');
    expect(await press('Escape')).toBe(false);
    expect(focused()).toBe('a');
  });

  it('do nothing where the element cannot be selected or focused, or the keyboard is off', async () => {
    const { page, fixture, focus, press, selected } = await open();
    await focus('#a');
    for (const [option, value] of [
      [page.selectable, false],
      [page.focusable, false],
      [page.silent, true],
    ] as const) {
      option.set(value);
      await fixture.whenStable();
      expect(await press('Enter')).toBe(false);
      option.set(!value);
      await fixture.whenStable();
    }
    expect(selected()).toEqual([[], []]);
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, focusable: node.id !== 'a' })));
    page.focusable.set(false);
    await fixture.whenStable();
    await press('Enter');
    expect(selected()).toEqual([[], []]);
    await focus('#b');
    await press('Enter');
    expect(selected()).toEqual([['b'], []]);
  });

  it('belong to a field, a button and what is behind wlNoKey inside of the node', async () => {
    const { page, focus, press, selected, position } = await open();
    for (const inside of ['#a input', '#a button', '#a p']) {
      await focus(inside);
      expect(await press('Enter')).toBe(false);
      expect(await press(' ')).toBe(false);
    }
    expect(selected()).toEqual([[], []]);
    page.selection().select({ nodes: ['a'] });
    for (const inside of ['#a input', '#a p']) {
      await focus(inside);
      for (const key of ['Escape', 'ArrowRight', 'Shift+ArrowRight']) expect(await press(key)).toBe(false);
    }
    expect(selected()).toEqual([['a'], []]);
    expect(position('a')).toEqual({ x: 0, y: 0 });
  });

  it.each(['select', 'textarea', '[contenteditable]'])('belong to a %s inside of the node', async (field) => {
    const { page, focus, focused, press, selected, position } = await open();
    await focus(`#a ${field}`);
    expect(document.activeElement?.matches(field)).toBe(true);
    expect(focused()).toBe('');
    for (const key of ['Enter', ' ']) expect(await press(key)).toBe(false);
    expect(selected()).toEqual([[], []]);
    page.selection().select({ nodes: ['a'] });
    for (const key of ['Escape', 'ArrowRight', 'Shift+ArrowRight']) expect(await press(key)).toBe(false);
    expect(selected()).toEqual([['a'], []]);
    expect(position('a')).toEqual({ x: 0, y: 0 });
  });

  it('can be bound to something else', async () => {
    const { page, focus, press, selected, position } = await open([
      provideWireloom(withKeymap({ Enter: null, ArrowLeft: 'selection.clear' })),
    ]);
    await focus('#a');
    expect(await press('Enter')).toBe(false);
    page.selection().select({ nodes: ['a'] });
    await press('ArrowLeft');
    expect(selected()).toEqual([[], []]);
    expect(position('a')).toEqual({ x: 0, y: 0 });
  });
});

describe('the arrow keys', () => {
  it('move every selected node by five pixels, four times as far with Shift, one transaction each', async () => {
    const { page, focus, press, position, committed, said } = await open();
    page.selection().replace({ nodes: ['b', 'a'] });
    committed.length = 0;
    await focus('#a');
    expect(await press('ArrowRight')).toBe(true);
    expect([position('a'), position('b')]).toEqual([
      { x: 5, y: 0 },
      { x: 205, y: 0 },
    ]);
    expect(said()).toBe(says('right', 5, 0));
    await press('Shift+ArrowDown');
    expect(position('a')).toEqual({ x: 5, y: 20 });
    expect(said()).toBe(says('down', 5, 20));
    await press('ArrowLeft');
    expect(said()).toBe(says('left', 0, 20));
    await press('ArrowUp');
    expect(said()).toBe(says('up', 0, 15));
    expect(committed.map(({ meta }) => [meta.origin, meta.label])).toEqual(Array(4).fill(['user', 'move']));
    page.state().apply(committed.at(-1)?.inverse.nodeChanges ?? []);
    expect(position('a')).toEqual({ x: 0, y: 20 });
  });

  it('move by the grid and onto it', async () => {
    const { page, fixture, focus, press, position } = await open();
    page.snap.set(true);
    page.nodes.set([testNode('a', 3, 4, { selected: true })]);
    await fixture.whenStable();
    await focus('#a');
    await press('ArrowRight');
    expect(position('a')).toEqual({ x: 20, y: 0 });
    await press('Shift+ArrowDown');
    expect(position('a')).toEqual({ x: 20, y: 120 });
  });

  it('stay inside the extents, and say where the node is', async () => {
    const { page, fixture, focus, press, position, said } = await open();
    page.extent.set([
      [0, 0],
      [102, 400],
    ]);
    // An extent needs the measured size.
    page.state().setMeasurements([{ id: 'a', dimensions: { width: 100, height: 40 } }]);
    page.selection().replace({ nodes: ['a'] });
    await fixture.whenStable();
    await focus('#a');
    await press('ArrowRight');
    expect(position('a')).toEqual({ x: 2, y: 0 });
    const first = said();
    expect(first).toBe(says('right', 2, 0));
    // The same text again has to be another one for the region that shows it.
    await press('ArrowRight');
    expect(said()).not.toBe(first);
    expect(said().trim()).toBe(first);
    await press('ArrowRight');
    expect(said()).toBe(first);
  });

  it('keep a node inside of its parent', async () => {
    const { page, fixture, focus, press, position } = await open();
    page.nodes.set([testNode('b', 200, 0), testNode('child', 2, 58, { parentId: 'b', extent: 'parent' })]);
    await fixture.whenStable();
    page.state().setMeasurements([
      { id: 'b', dimensions: { width: 100, height: 80 } },
      { id: 'child', dimensions: { width: 40, height: 20 } },
    ]);
    page.selection().replace({ nodes: ['child'] });
    await fixture.whenStable();
    await focus('#child');
    await press('ArrowLeft');
    expect(position('child')).toEqual({ x: 0, y: 58 });
    await press('Shift+ArrowDown');
    expect(position('child')).toEqual({ x: 0, y: 60 });
    await press('Shift+ArrowRight');
    await press('Shift+ArrowRight');
    await press('Shift+ArrowRight');
    await press('Shift+ArrowRight');
    expect(position('child')).toEqual({ x: 60, y: 60 });
  });

  it('say the absolute position in whole numbers', async () => {
    const { page, focus, press, said } = await open();
    page.selection().replace({ nodes: ['child'] });
    await focus('#child');
    await press('ArrowDown');
    expect(said()).toBe(says('down', 210, 25));
  });

  it('run the drag modifiers in the injection context of the flow', async () => {
    const { page, focus, press, position } = await open([
      provideWireloom(
        withDragModifiers((positions) => {
          const selected = inject(SelectionState).nodeIds();
          return new Map(Array.from(positions, ([id, { x }]) => [id, { x: x * 2, y: selected.length * 7 }]));
        }),
      ),
    ]);
    page.selection().replace({ nodes: ['a'] });
    await focus('#a');
    await press('ArrowRight');
    expect(position('a')).toEqual({ x: 10, y: 7 });
  });

  it('are announced where the application has put the node in a controlled flow', async () => {
    const { page, fixture, focus, press, said } = await open();
    page.nodes.set([testNode('a', 0, 0, { selected: true })]);
    page.controlled.set(true);
    await fixture.whenStable();
    await focus('#a');
    await press('ArrowRight');
    expect(page.nodes()[0]?.position).toEqual({ x: 5, y: 0 });
    expect(said()).toBe(says('right', 5, 0));
  });

  it('are announced where an interceptor has let the node go', async () => {
    const { page, focus, press, said } = await open([
      provideWireloom(
        withChangeInterceptors((changes, next) => {
          next({ ...changes, nodeChanges: changes.nodeChanges.filter(({ type }) => type !== 'position') });
        }),
      ),
    ]);
    page.selection().replace({ nodes: ['a'] });
    await focus('#a');
    await press('ArrowRight');
    expect(said()).toBe(says('right', 0, 0));
  });

  it('do nothing on a node that is not selected or not draggable, or with the keyboard off', async () => {
    const { page, fixture, focus, press, position, said } = await open();
    await focus('#a');
    expect(await press('ArrowRight')).toBe(false);
    page.selection().replace({ nodes: ['a'] });
    page.draggable.set(false);
    await fixture.whenStable();
    expect(await press('ArrowRight')).toBe(false);
    page.draggable.set(true);
    page.silent.set(true);
    await fixture.whenStable();
    expect(await press('ArrowRight')).toBe(false);
    await focus('#ab');
    page.silent.set(false);
    await fixture.whenStable();
    expect(await press('ArrowRight')).toBe(false);
    expect(position('a')).toEqual({ x: 0, y: 0 });
    expect(said()).toBe('');
  });

  it('move the selection from the box around it, without an announcement', async () => {
    const { page, fixture, press, position, said } = await open();
    page.selection().replace({ nodes: ['a', 'b'] });
    page.selection().setBoxActive(true);
    await fixture.whenStable();
    expect(document.activeElement?.tagName).toBe('SECTION');
    expect(await press('ArrowDown')).toBe(true);
    expect([position('a'), position('b')]).toEqual([
      { x: 0, y: 5 },
      { x: 200, y: 5 },
    ]);
    expect(said()).toBe('');
    page.silent.set(true);
    await fixture.whenStable();
    expect(await press('ArrowDown')).toBe(false);
  });
});

describe('the commands of the keys', () => {
  it('can be run by a button', async () => {
    const { page, position, selected, said } = await open();
    const commands = page.commands();
    expect(commands.canExecute('selection.move')()).toBe(false);
    page.selection().setBoxActive(true);
    void commands.execute('selection.set', { nodes: ['a', 'nobody'], edges: ['ab'] });
    expect(selected()).toEqual([['a'], ['ab']]);
    expect(page.selection().boxActive()).toBe(false);
    expect(commands.canExecute('selection.move')()).toBe(true);
    void commands.execute('selection.move', { x: 12, y: -3 });
    expect(position('a')).toEqual({ x: 12, y: -3 });
    expect(said()).toBe('');
    page.draggable.set(false);
    TestBed.tick();
    expect(commands.canExecute('selection.move')()).toBe(false);
  });
});

describe('a node that receives the focus', () => {
  const far = (): Node[] => [
    testNode('a', 0, 0),
    testNode('b', 2000, 1000),
    testNode('child', 100, 60, { parentId: 'b' }),
  ];

  /** jsdom shows the focus of every element. */
  async function openFar() {
    const flow = await open();
    flow.page.nodes.set(far());
    await flow.fixture.whenStable();
    return { ...flow, viewport: () => flow.page.viewport().viewport() };
  }

  it('is centred at the current zoom when no part of it is visible, a child by its absolute position', async () => {
    const { page, focus, viewport } = await openFar();
    await page.viewport().setViewport({ x: 0, y: 0, zoom: 2 });
    await focus('#a');
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 2 });
    await focus('#child');
    // Its centre is at 2150, 1080 and comes to 400, 300.
    expect(viewport()).toEqual({ x: 400 - 2150 * 2, y: 300 - 1080 * 2, zoom: 2 });
  });

  it('moves nothing when a part of it is visible, or when something inside it has the focus', async () => {
    const { page, focus, viewport } = await openFar();
    await page.viewport().setViewport({ x: -95, y: 0, zoom: 1 });
    await focus('#a');
    await focus('#b button');
    await focus('#ab');
    expect(viewport()).toEqual({ x: -95, y: 0, zoom: 1 });
  });

  it('moves nothing without autoPanOnNodeFocus, or with disableKeyboardA11y', async () => {
    const { page, fixture, focus, viewport } = await openFar();
    page.autoPan.set(false);
    await fixture.whenStable();
    await focus('#b');
    page.autoPan.set(true);
    page.silent.set(true);
    await fixture.whenStable();
    await focus('#child');
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('moves nothing when the pointer gave it the focus', async () => {
    const { element, focus, viewport } = await openFar();
    const matches = vi.spyOn(element('#b'), 'matches').mockReturnValue(false);
    await focus('#b');
    expect(matches).toHaveBeenCalledWith(':focus-visible');
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe('an edge that receives the focus', () => {
  it('is centred when no part of it can be visible, also a straight one', async () => {
    const { page, fixture, focus } = await open();
    const viewport = () => page.viewport().viewport();
    await focus('#ab');
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    await page.viewport().setViewport({ x: -3000, y: 0, zoom: 2 });
    await focus('#ba');
    // From 0 to 300 and from 0 to 40.
    expect(viewport()).toEqual({ x: 400 - 150 * 2, y: 300 - 20 * 2, zoom: 2 });
    await page.viewport().setViewport({ x: -3000, y: 0, zoom: 1 });
    page.autoPan.set(false);
    await fixture.whenStable();
    await focus('#ab');
    expect(viewport().x).toBe(-3000);
  });
});

describe('the announcer', () => {
  it('knows the texts: of the option, of withMessages(), then the ones of upstream', () => {
    TestBed.configureTestingModule({
      providers: [
        provideWireloom(
          withMessages({
            'controls.ariaLabel': 'Leiste',
            'controls.zoomIn.ariaLabel': 'Näher',
            'minimap.ariaLabel': 'Bild',
          }),
        ),
      ],
    });
    // The nearest provider wins, text by text: this one is at the component around the flow.
    const injector = createFlowInjector(provideWireloom(withMessages({ 'minimap.ariaLabel': 'Karte' })));
    injector.get(FlowOptions).connect({ ariaLabelConfig: signal({ 'controls.ariaLabel': 'Barre' }) });
    const announcer = injector.get(FlowAnnouncer);
    expect(announcer.messages()['controls.ariaLabel']).toBe('Barre');
    expect(announcer.messages()['controls.zoomIn.ariaLabel']).toBe('Näher');
    expect(announcer.messages()['minimap.ariaLabel']).toBe('Karte');
    expect(announcer.messages()['controls.zoomOut.ariaLabel']).toBe('Zoom Out');
    expect(announcer.message()).toBe('');
  });

  it('says a move in the words of the application', async () => {
    const { page, focus, press, said } = await open();
    page.labels.set({
      'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }: { direction: string; x: number; y: number }) =>
        `${direction}: ${String(x)}/${String(y)}`,
    });
    page.selection().replace({ nodes: ['a'] });
    await focus('#a');
    await press('ArrowUp');
    expect(said()).toBe('up: 0/-5');
  });

  it('can be one of the application', async () => {
    const heard: string[] = [];
    class OwnAnnouncer extends FlowAnnouncer {
      override readonly messages = signal({
        'node.a11yDescription.ariaLiveMessage': () => 'own',
      } as unknown as ReturnType<FlowAnnouncer['messages']>).asReadonly();
      override readonly message = signal('').asReadonly();
      override announce(text: string): void {
        heard.push(text);
      }
    }
    const { page, focus, press } = await open([
      { provide: FLOW_OVERRIDES, useValue: [{ provide: FlowAnnouncer, useClass: OwnAnnouncer }] },
    ]);
    page.selection().replace({ nodes: ['a'] });
    await focus('#a');
    await press('ArrowUp');
    expect(heard).toEqual(['own']);
  });

  it('forgets what it said when the flow ends', async () => {
    const { page, fixture } = await open();
    const announcer = page.announcer();
    announcer.announce('saved');
    expect(announcer.message()).toBe('saved');
    fixture.destroy();
    expect(announcer.message()).toBe('');
  });
});

describe('the cost and the server', () => {
  it('needs as many key and focus listeners for 1000 nodes as for 3', async () => {
    const count = async (nodes: readonly Node[]): Promise<number> => {
      const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
      const { page, fixture } = await open();
      page.nodes.set(nodes);
      await fixture.whenStable();
      const counted = add.mock.calls.filter(([type]) => /^(key|focus)/.test(type)).length;
      add.mockRestore();
      fixture.destroy();
      TestBed.resetTestingModule();
      return counted;
    };
    const few = await count(gridNodes(3));
    expect(few).toBeGreaterThan(0);
    expect(await count(gridNodes(1000))).toBe(few);
  }, 60_000);

  it('starts on the server without anything of a browser', async () => {
    expect(await renderOnServer(Page)).toContain('wl-node');
  });
});
