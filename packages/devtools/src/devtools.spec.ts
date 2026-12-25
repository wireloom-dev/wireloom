import { Component, ErrorHandler, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Panel,
  Wireloom,
  errorMessages,
  provideFlowCommand,
  provideWireloom,
  withKeymap,
  type Node,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Graph, OnePage, PanelReader, openPage } from './devtools-page.test-d';
import { Devtools } from './public-api';

/** What the flow has to do for somebody who listens. */
const listeners = ({ runtime }: FlowHarness) => ({
  transaction: runtime.events.handlers('transaction'),
  frame: runtime.events.handlers('transactionFrame'),
  log: Object.hasOwn(runtime.diagnostics, 'log'),
  portals: runtime.portals.entries('root')().length,
});

@Component({
  imports: [Devtools, Panel, Wireloom],
  template: `<wire-loom id="flow" controlled [nodes]="nodes()" [edges]="edges()">
    <wl-panel position="top-right"><wl-devtools [(open)]="open" /></wl-panel>
  </wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class Controlled extends Graph {}

@Component({
  imports: [Devtools, FlowProvider, Wireloom],
  template: `
    <wl-flow-provider>
      <wl-devtools class="one" [open]="true" /><wire-loom id="one" [nodes]="nodes()" />
    </wl-flow-provider>
    <wl-flow-provider>
      <wl-devtools class="two" [open]="true" /><wire-loom id="two" [nodes]="others()" />
    </wl-flow-provider>
  `,
  encapsulation: ViewEncapsulation.None,
})
class Two extends Graph {
  readonly others = signal<Node[]>([{ id: 'z', position: { x: 0, y: 0 }, data: {} }]);
}

describe('<wl-devtools>', () => {
  it('is a button that listens to nothing until it is opened, and leaves nothing behind when it is closed', async () => {
    @Component({
      imports: [Devtools, Wireloom],
      template: `<wire-loom id="flow" [(nodes)]="nodes"><wl-devtools [(open)]="open" /></wire-loom>`,
      encapsulation: ViewEncapsulation.None,
    })
    class Closed extends Graph {
      override readonly open = signal(false);
    }
    const { page, flow, panel } = await openPage(Closed);
    const before = listeners(flow);
    expect(before).toMatchObject({ log: false, portals: 0 });
    expect(panel.one('button').textContent.trim()).toBe('Developer tools of flow');
    expect(panel.one('button').getAttribute('aria-expanded')).toBe('false');
    expect(panel.all('[role=tab]')).toEqual([]);

    await panel.click('Developer tools');
    expect(page.open()).toBe(true);
    expect(listeners(flow)).toMatchObject({ transaction: before.transaction + 1, log: true });
    await panel.click('Performance');
    await panel.check();
    expect(listeners(flow).portals).toBe(1);

    await panel.click('Developer tools');
    expect(page.open()).toBe(false);
    expect(listeners(flow)).toEqual(before);
    // Neither a frame nor a timer is left.
    expect(flow.runtime.clock).toMatchObject({ scheduled: 0 });
    await flow.node('a').drag({ x: 10, y: 0 });
    expect(panel.all('[role=tab]')).toEqual([]);
  });

  it('says that there is no flow when it is outside of one', () => {
    @Component({ imports: [Devtools], template: '<wl-devtools />', encapsulation: ViewEncapsulation.None })
    class Alone {}
    const handleError = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError } }] });
    TestBed.createComponent(Alone);
    TestBed.tick();
    expect(handleError).toHaveBeenCalledWith(new Error(errorMessages.error001()));
  });

  it('is about the flow it is in, with several on the page', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Two);
    const root = fixture.nativeElement as HTMLElement;
    const flow = FlowHarness.find(fixture, 'two');
    await flow.settle();
    const read = (name: string) => {
      const element = root.querySelector(`.${name}`)?.parentElement;
      if (!element) throw new Error(name);
      return new PanelReader(flow, element);
    };
    expect(read('one').rows().length).toBe(4);
    expect(read('two').rows()).toEqual(['z · default']);
    expect(read('two').one('button').textContent).toContain('of two');
    await read('one').click('Log');
    await read('two').click('Log');
    await flow.node('z').drag({ x: 20, y: 0 });
    await read('two').refresh();
    expect(read('two').rows().join()).toContain('node-drag');
    expect(read('one').rows().join()).not.toContain('node-drag');
    const ids = [...root.querySelectorAll('[role=tabpanel]')].map(({ id }) => id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('the inspector', () => {
  it('shows a node with all the flow knows, and follows it while it is edited', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    expect(panel.rows()).toEqual(['a · default', 'b · default', 'group · group', 'child · default · in group']);
    await panel.click('child');
    expect(panel.one('pre').textContent).toContain('position: {\n      x: 20\n      y: 60');
    expect(panel.one('pre').textContent).toContain('"cb"');
    await flow.node('child').drag({ x: 5, y: 0 });
    expect(panel.one('pre').textContent).toContain('x: 25');
    expect(panel.rows()[3]).toContain('child · default · in group · selected');

    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'child' ? { ...node, data: { done: true } } : node)));
    await flow.settle();
    expect(panel.one('pre').textContent).toContain('done: true');
    await flow.node('child').delete();
    expect(panel.rows().length).toBe(3);
    expect(panel.all('pre')).toEqual([]);
  });

  it('shows the edges with their ends', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    await panel.click('Edges');
    expect(panel.rows()).toEqual(['ab · default · a → b', 'cb · default · child → b']);
    await panel.click('ab');
    expect(panel.one('pre').textContent).toContain('sourceX: 75');
    page.edges.update(([first]) => (first ? [{ ...first, selected: true, hidden: true, type: 'step' }] : []));
    await flow.settle();
    expect(panel.rows()[0]).toMatch(/^ab · step · a → b · selected · hidden/);
    await panel.click('ab');
    expect(panel.all('pre')).toEqual([]);
  });

  it('shows markup in the data as text', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    page.nodes.set([{ id: '<b>x</b>', position: { x: 0, y: 0 }, data: { html: '<img src=x>' } }]);
    await flow.settle();
    await panel.click('<b>x</b>');
    expect(panel.all('img, b')).toEqual([]);
    expect(panel.one('pre').textContent).toContain('html: "<img src=x>"');
  });

  it('has a page of a long list and a search, not all of it', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    page.nodes.set(
      Array.from({ length: 5000 }, (_, index) => ({
        id: `n${String(index)}`,
        position: { x: index * 200, y: 0 },
        data: { label: `Task ${String(index)}` },
        hidden: index > 5,
      })),
    );
    await flow.settle();
    expect(panel.rows().length).toBe(50);
    expect(panel.one('[role=status]').textContent).toBe('1 to 50 of 5000 nodes');
    await panel.click('Next');
    expect(panel.rows()[0]).toBe('n50 · default · hidden');
    await panel.click('Previous');
    expect(panel.rows()[0]).toBe('n0 · default');

    await panel.type('task 4999');
    expect(panel.rows()).toEqual(['n4999 · default · hidden']);
    expect(panel.one('[role=status]').textContent).toBe('1 node');
    // A frame of a drag asks for the nodes on the page, and does not search all of them.
    const asked = vi.spyOn(flow.runtime.nodes, 'node');
    await panel.type('n1');
    const searched = asked.mock.calls.length;
    asked.mockClear();
    await flow.node('n1').drag({ x: 5, y: 0 });
    expect(searched).toBeGreaterThan(5000);
    expect(asked.mock.calls.length).toBeLessThan(searched / 2);
  });

  it('can show only what is selected in the flow', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.check();
    expect(panel.rows()).toEqual([]);
    await flow.node('b').click();
    expect(panel.rows()).toEqual(['b · default · selected']);
  });

  it('reads the viewport', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Viewport');
    await flow.pan({ x: 30, y: -10 });
    expect([panel.cell('x'), panel.cell('y'), panel.cell('Zoom')]).toEqual(['30', '-10', '1']);
    expect(panel.cell('Size')).toBe('800 × 600 px');
    expect(panel.cell('Shows')).toBe('from -30, 10 to 770, 610');
    expect(panel.cell('Nodes')).toBe('4, 0 selected, 0 hidden');
    expect([panel.cell('Ready'), panel.cell('Nodes measured')]).toEqual(['yes', 'all']);
  });
});

describe('the log', () => {
  it('has a whole drag as one line, with origin, label, changes and inverse', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Log');
    expect(panel.rows()).toEqual(['Nothing was written since the panel was opened.']);
    await flow.node('a').drag({ x: 40, y: 0 });
    await panel.refresh();
    const drags = panel.rows().filter((row) => row.includes('node-drag'));
    expect(drags.length).toBe(1);
    expect(drags[0]).toMatch(/by user .*committed · 1 node, 0 edges · \d+ frames? in \d+ ms · gesture node-drag/);
    const entry = panel.all('li button').find((row) => row.textContent.includes('node-drag'));
    entry?.click();
    await flow.settle();
    const [changes, inverse] = panel.all('pre').map(({ textContent }) => textContent);
    expect(changes).toContain('x: 40');
    expect(inverse).toContain('x: 0');
  });

  it('answers what changed a node, from the inspector', async () => {
    const { flow, panel } = await openPage(OnePage);
    flow.runtime.transactions.transact(
      () => {
        flow.runtime.nodes.updateNodeData('a', { done: true });
        flow.runtime.nodes.updateNodeData('b', { done: true });
      },
      { label: 'finish' },
    );
    flow.runtime.nodes.updateNodeData('b', { done: false });
    await panel.refresh();
    await panel.click('a · default');
    await panel.click('What changed it');
    expect(panel.one('[aria-selected=true]').textContent.trim()).toBe('Log');
    expect(document.activeElement).toBe(panel.one('[aria-selected=true]'));
    expect(panel.rows().length).toBe(1);
    await panel.click('finish');
    // Of a transaction with several elements only the part of this one.
    expect(panel.one('pre').textContent).toContain('id: "a"');
    expect(panel.one('pre').textContent).not.toContain('id: "b"');
    await panel.type('');
    expect(panel.rows().length).toBe(2);
    expect(panel.rows()[0]).toContain('by api');
    await panel.click('Clear');
    expect(panel.rows()).toEqual(['Nothing was written since the panel was opened.']);
  });

  it('says when a transaction runs and when it was taken back', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Log');
    const move = (x: number) => ({ nodeChanges: [{ id: 'a', type: 'position' as const, position: { x, y: 0 } }] });
    const live = flow.runtime.transactions.begin({ label: 'nudge' });
    live.update(move(1));
    live.update(move(2));
    await panel.refresh();
    expect(panel.rows()[0]).toMatch(/nudge by user .*running .*2 frames/);
    await panel.click('nudge');
    expect(panel.text()).toContain('It is known when the transaction is committed.');
    live.rollback();
    await panel.refresh();
    expect(panel.rows()[0]).toMatch(/taken back/);
    expect(panel.text()).toContain('The transaction was taken back.');

    // One that ends where it began tells nothing at its end. The next transaction brings it to light.
    const still = flow.runtime.transactions.begin({ label: 'nothing' });
    still.update(move(3));
    still.update(move(0));
    still.rollback();
    const next = flow.runtime.transactions.begin({ label: 'nothing' });
    next.update(move(7));
    next.commit();
    await panel.refresh();
    expect(panel.rows().map((row) => /running|taken back|committed/.exec(row)?.[0])).not.toContain('running');
  });

  it('keeps the last hundred', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Log');
    for (let index = 0; index < 150; index += 1) flow.runtime.nodes.updateNodeData('a', { index });
    expect(panel.rows().length).toBe(1);
    await panel.refresh();
    expect(panel.rows().length).toBe(100);
  });

  it('shows what a controlled flow proposes, one line for a drag', async () => {
    const { flow, panel } = await openPage(Controlled);
    await panel.click('Log');
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.node('a').drag({ x: 40, y: 0 });
    await panel.refresh();
    const drags = panel.rows().filter((row) => row.includes('node-drag'));
    expect(drags.length).toBe(2);
    expect(drags[0]).toContain('proposed');
    panel.all('li button').at(0)?.click();
    await flow.settle();
    expect(panel.text()).toContain('The flow is controlled');
  });

  it('counts the elements of a new order, which has no changes', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    await panel.click('Log');
    flow.runtime.nodes.setNodes([...page.nodes()].reverse());
    flow.runtime.edges.setEdges([...page.edges()].reverse());
    await panel.refresh();
    panel.all('li button').at(0)?.click();
    await flow.settle();
    expect(panel.one('pre').textContent).toContain('edgeOrder');
  });
});

describe('the input', () => {
  it('shows who asked for a press, who got it, and what runs', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Input');
    expect(panel.one('[data-wl-devtools-active]').textContent).toBe('none');
    expect(panel.text()).toContain('Press on the flow');
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(panel.rows().length).toBe(1);
    expect(panel.rows()[0]).toContain('node a');
    expect(panel.cell('marquee')).toMatch(/^may not ask: /);
    const drag = panel.all('tr').filter((row) => row.querySelector('th')?.textContent === 'node-drag');
    expect(drag.map((row) => row.querySelector('td')?.textContent)).toEqual([
      'may ask: a-node-is-dragged',
      'claims',
      'starts',
      'ends',
    ]);
    expect(panel.text()).not.toContain('wl-devtools');
  });

  it('answers why a drag did not start', async () => {
    @Component({
      imports: [Devtools, Wireloom],
      template: `<wire-loom id="flow" [nodesDraggable]="false" [(nodes)]="nodes"
        ><wl-devtools [open]="true"
      /></wire-loom>`,
      encapsulation: ViewEncapsulation.None,
    })
    class Locked extends Graph {}
    const { flow, panel } = await openPage(Locked);
    await panel.click('Input');
    await flow.node('a').drag({ x: 40, y: 0 });
    const drag = panel.all('tr').filter((row) => row.querySelector('th')?.textContent === 'node-drag');
    // It was asked and did not want the press; the pane got it.
    expect(drag.map((row) => row.querySelector('td')?.textContent)).toEqual(['may ask: a-node-is-dragged']);
  });

  it('keeps the debug log going, also when somebody else has wrapped it since', async () => {
    const { page, flow, panel } = await openPage(OnePage);
    const { diagnostics } = flow.runtime;
    const later = vi.fn();
    const ours = diagnostics.log.bind(diagnostics);
    diagnostics.log = (...line) => {
      later(...line);
      ours(...line);
    };
    const theirs = Object.getOwnPropertyDescriptor(diagnostics, 'log')?.value as unknown;
    page.open.set(false);
    await flow.settle();
    expect(Object.getOwnPropertyDescriptor(diagnostics, 'log')?.value).toBe(theirs);
    await flow.node('a').drag({ x: 10, y: 0 });
    expect(later).toHaveBeenCalled();
    expect(panel.all('[role=tab]')).toEqual([]);
    page.open.set(true);
    await flow.settle();
    page.open.set(false);
    await flow.settle();
    expect(Object.getOwnPropertyDescriptor(diagnostics, 'log')?.value).toBe(theirs);
  });
});

describe('the commands', () => {
  it('are all there with their keys', async () => {
    let allowed = false;
    const { flow, panel } = await openPage(OnePage, [
      provideWireloom(withKeymap({ 'Mod+j': 'tasks.join', x: 'nobody.knows' })),
      provideFlowCommand({ id: 'tasks.join', title: 'Join', execute: () => undefined, canExecute: () => allowed }),
    ]);
    await panel.click('Commands');
    for (const { id } of flow.runtime.commands.list()) expect(panel.text()).toContain(id);
    expect(panel.cell('tasks.join Join')).toBe('Mod+j | no');
    expect(panel.cell('nobody.knows')).toBe('x | no command');
    allowed = true;
    const end = flow.runtime.keymap.bind({ keyCode: ['j', 'k'], command: 'tasks.join', when: () => true });
    await flow.settle();
    expect(panel.cell('tasks.join Join')).toContain('Mod+j, j, k (sometimes)');
    end();
  });
});

describe('the performance', () => {
  it('asks for frames only while its numbers are shown', async () => {
    const { flow, panel } = await openPage(OnePage);
    await flow.advance(500);
    expect(flow.runtime.clock).toMatchObject({ scheduled: 0 });
    await panel.click('Performance');
    expect(flow.runtime.clock).toMatchObject({ scheduled: 1 });
    await panel.click('Nodes');
    expect(flow.runtime.clock).toMatchObject({ scheduled: 0 });
  });

  it('counts the nodes and edges a frame has written, the children and edges of a moved node among them', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Performance');
    await panel.refresh();
    expect(panel.cell('Transactions and their frames')).toBe('0');
    expect(panel.text()).toContain('Nothing was written yet.');
    await flow.node('group').drag({ x: 40, y: 0 });
    await panel.refresh();
    flow.runtime.nodes.updateNode('group', { position: { x: 90, y: 0 } });
    await panel.refresh();
    await panel.refresh();
    // The group and its child, and the edge of the child.
    expect(panel.cell('Nodes written in the last one')).toBe('2');
    expect(panel.cell('Edges written in the last one')).toBe('1');
    expect(Number(panel.cell('Transactions and their frames'))).toBeGreaterThan(2);
    expect(panel.rows()[0]).toMatch(/^node group: \d+$/);
    expect(panel.cell('Time of a frame')).toMatch(/^1\d\.\d ms, at most 16\.0 ms$/);
    expect(panel.cell('Frames of more than 50 ms')).toBe('0');
    await panel.click('Reset');
    expect(panel.cell('Transactions and their frames')).toBe('0');
  });

  it('counts what is written without a transaction, and a frame that wrote less again', async () => {
    const { page, panel } = await openPage(OnePage);
    await panel.click('Performance');
    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'a' ? { ...node, data: { label: 'new' } } : node)));
    await panel.refresh();
    await panel.refresh();
    expect(panel.cell('Transactions and their frames')).toBe('0');
    expect(panel.cell('Nodes written in the last one')).toBe('1');
    expect(panel.cell('Edges written in the last one')).toBe('0');
  });

  it('counts a rollback, and the commit of a drag not again', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Performance');
    const { transactions } = flow.runtime;
    const move = (x: number) => ({ nodeChanges: [{ id: 'a', type: 'position' as const, position: { x, y: 0 } }] });
    const first = transactions.begin({ label: 'nudge' });
    first.update(move(1));
    first.commit();
    const second = transactions.begin({ label: 'nudge' });
    second.update(move(2));
    second.rollback();
    transactions.commit(move(9), { origin: 'user', label: 'nudge' });
    await panel.refresh();
    await panel.refresh();
    expect(panel.cell('Transactions and their frames')).toBe('4');
  });

  it('shows the numbers over the flow while another tab is open', async () => {
    const { flow, panel } = await openPage(OnePage);
    await panel.click('Performance');
    await panel.check();
    await panel.click('Nodes');
    await flow.advance(1200);
    const [overlay] = flow.element.querySelectorAll('[data-wl-devtools-overlay]');
    expect(overlay?.textContent).toMatch(/^6\d fps · 16\.0 ms, at most 16\.0 ms · 0 nodes, 0 edges$/);
    expect(overlay?.getAttribute('aria-hidden')).toBe('true');
  });
});
