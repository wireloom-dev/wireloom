import { Component, DestroyRef } from '@angular/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import { FlowProvider, Wireloom } from '@wireloom/core';
import { Grouped, OnFlow, OnProvider, Page, open, stateOf } from './history-page.test-d';
import { WlHistory } from './public-api';

type Opened = Awaited<ReturnType<typeof open>>;

@Component({
  imports: [NodeResizeControl, WlHistory, Wireloom],
  template: `<wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges" edgesReconnectable
    ><wl-node-resize-control nodeId="a" position="top-left" class="control"
  /></wire-loom>`,
})
class Resizing extends Page {}

@Component({
  imports: [FlowProvider, WlHistory, Wireloom],
  template: `<wl-flow-provider><wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges" /></wl-flow-provider>`,
})
class InsideProvider extends Page {}

const edits: Record<string, (opened: Opened) => Promise<void>> = {
  'a drag of a node that was not selected': ({ flow }) => flow.node('a').drag({ x: 40, y: 30 }),
  'a drag of a parent': ({ flow }) => flow.node('group').drag({ x: 40, y: 30 }),
  'a resize that moves the node': async ({ flow, root }) => {
    const control = root.querySelector('.control');
    if (!control) throw new Error('No control.');
    flow.driver.drag({ x: 0, y: 0 }, { x: -40, y: -50 }, { on: control });
    await flow.settle();
  },
  'a connection': ({ flow }) => flow.connect({ source: 'a', target: 'o' }),
  'a reconnection': async ({ flow, root }) => {
    const anchor = root.querySelector('.angular-flow__edgeupdater-target');
    if (!anchor) throw new Error('No anchor.');
    const { targetX: x, targetY: y } = flow.edge('ab').endpoints();
    const target = flow.node('o').handle('target');
    flow.driver.drag({ x, y }, target.position(), { on: anchor, to: target.element });
    await flow.settle();
    expect(flow.runtime.edges.list().map((edge) => [edge.source, edge.target])).toEqual([
      ['o', 'b'],
      ['a', 'o'],
    ]);
  },
  'a deletion in the middle, with the edges of the node': ({ flow }) => flow.node('o').delete(),
  'a deletion of a parent with its child': ({ flow }) => flow.node('group').delete(),
  'a new order': async ({ flow }) => {
    flow.runtime.nodes.setNodes((nodes) => [...nodes].reverse());
    await flow.settle();
  },
  'new data': async ({ flow }) => {
    flow.runtime.nodes.updateNodeData('a', { label: 'new', color: 'red' });
    await flow.settle();
  },
};

describe('undo and redo', () => {
  it.each(Object.entries(edits))('of %s give back nodes, edges and selection', async (_name, edit) => {
    const opened = await open(Resizing);
    const { page, flow, undo, redo, canUndo, canRedo } = opened;
    // A step before it, with a selection.
    await flow.node('b').drag({ x: 0, y: 50 });
    const before = stateOf(page);
    expect(before.nodes.filter(({ selected }) => selected).map(({ id }) => id)).toEqual(['b']);
    await edit(opened);
    const after = stateOf(page);
    expect(after).not.toEqual(before);

    expect(await undo()).toBe(true);
    expect(stateOf(page)).toEqual(before);
    expect(await redo()).toBe(true);
    expect(stateOf(page)).toEqual(after);
    expect(canRedo()).toBe(false);
    await undo();
    expect(stateOf(page)).toEqual(before);
    await undo();
    expect(canUndo()).toBe(false);
    await redo();
    expect(stateOf(page)).toEqual(before);
    await redo();
    expect(stateOf(page)).toEqual(after);
  });

  it('take back a drag of many frames as one step', async () => {
    const { page, flow, undo, canUndo, steps } = await open(OnFlow);
    const before = stateOf(page);
    flow.driver.down({ x: 75, y: 20 }, { on: flow.node('a').element });
    for (let x = 80; x < 400; x += 5) {
      flow.driver.move({ x, y: 20 });
      await flow.advance(16);
    }
    flow.driver.up();
    await flow.settle();
    expect(flow.node('a').position().x).toBeGreaterThan(200);
    expect(steps.filter(({ nodeChanges }) => nodeChanges.some(({ type }) => type === 'position'))).toHaveLength(1);
    await undo();
    expect(stateOf(page)).toEqual(before);
    expect(canUndo()).toBe(false);
  });

  it('bring back the selection from before the step, and with redo the one from before the undo', async () => {
    const { page, flow, undo, redo } = await open(OnFlow);
    const selected = () => page.nodes().flatMap((node) => (node.selected ? [node.id] : []));
    await flow.node('b').click();
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.node('o').click();
    await flow.node('group').click();
    expect(selected()).toEqual(['group']);
    await undo();
    expect(selected()).toEqual([]);
    await flow.node('b').click();
    await redo();
    expect(selected()).toEqual(['group']);
    expect(flow.node('a').position().x).toBe(10);
  });

  it('do not count a selection or a measurement as a step', async () => {
    const { flow, canUndo, undo } = await open(OnFlow);
    await flow.node('a').click();
    await flow.marquee({ x: -10, y: -10 }, { x: 500, y: 100 });
    flow.runtime.transactions.commit(
      {
        nodeChanges: [
          { id: 'child', type: 'dimensions', dimensions: { width: 500, height: 50 } },
          { id: 'group', type: 'dimensions', dimensions: { width: 600, height: 200 }, setAttributes: true },
        ],
      },
      { label: 'measure' },
    );
    expect(canUndo()).toBe(false);
    expect(await undo()).toBeUndefined();
  });

  it('forget what was taken back when something new happens', async () => {
    const { flow, undo, canRedo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    await undo();
    expect(canRedo()).toBe(true);
    await flow.node('b').click();
    expect(canRedo()).toBe(true);
    await flow.node('b').drag({ x: 40, y: 0 });
    expect(canRedo()).toBe(false);
  });

  it('write transactions with the origin history, which are not recorded', async () => {
    const { flow, undo, redo, steps, canUndo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    steps.length = 0;
    await undo();
    await redo();
    expect(steps.map(({ meta }) => meta)).toEqual([
      { origin: 'history', label: 'history.undo' },
      { origin: 'history', label: 'history.redo' },
    ]);
    await undo();
    expect(canUndo()).toBe(false);
  });

  it('leave out what a plugin has derived, and keep what was taken back', async () => {
    const { flow, undo, canUndo, canRedo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 30 });
    await undo();
    const move = { id: 'b', type: 'position', position: { x: 7, y: 7 } } as const;
    flow.runtime.transactions.commit({ nodeChanges: [move] }, { origin: 'derived', label: 'route' });
    await flow.settle();
    expect(flow.runtime.nodes.node('b')?.position).toEqual({ x: 7, y: 7 });
    expect([canUndo(), canRedo()]).toEqual([false, true]);
  });

  it('leave a step alone that changes what is being dragged', async () => {
    const { flow, undo, canUndo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    flow.driver.down({ x: 100, y: 20 }, { on: flow.node('a').element });
    flow.driver.move({ x: 150, y: 20 });
    flow.driver.move({ x: 200, y: 20 });
    await flow.settle();
    expect(await undo()).toBe(false);
    flow.driver.up();
    await flow.settle();
    await undo();
    expect(flow.node('a').position().x).toBe(40);
    await undo();
    expect(flow.node('a').position().x).toBe(0);
    expect(canUndo()).toBe(false);
  });

  it('keep the step when an interceptor refuses, and when it throws', async () => {
    const { page, flow, undo, canUndo } = await open(OnFlow);
    const { transactions } = flow.runtime;
    const before = stateOf(page);
    await flow.node('a').drag({ x: 40, y: 0 });
    const after = stateOf(page);
    const refuse = transactions.intercept(() => undefined);
    expect(await undo()).toBe(false);
    refuse();
    const fail = transactions.intercept(() => {
      throw new Error('no');
    });
    expect(() => flow.runtime.commands.execute('history.undo')).toThrow('no');
    fail();
    await flow.settle();
    expect(stateOf(page)).toEqual(after);
    expect(canUndo()).toBe(true);
    await undo();
    expect(stateOf(page)).toEqual(before);
  });

  it('are not a part of the transaction they are called in', async () => {
    const { page, flow, steps, undo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    steps.length = 0;
    flow.runtime.transactions.transact(
      () => {
        flow.runtime.nodes.updateNodeData('o', { label: 'O' });
        void flow.runtime.commands.execute('history.undo');
      },
      { origin: 'agent', label: 'both' },
    );
    await flow.settle();
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['history', 'agent']);
    expect(page.nodes().map(({ position }) => position.x)).toEqual([0, 300, 600, 0, 20]);
    await undo();
    expect(page.nodes()[1]?.data).toEqual({});
  });

  it('go on to the step before when the changes of a step come to nothing', async () => {
    const { page, flow, undo } = await open(Grouped);
    const before = stateOf(page);
    await flow.node('a').drag({ x: 40, y: 0 });
    const { nodes, transactions } = flow.runtime;
    for (const width of [301, 300]) {
      transactions.transact(
        () => {
          nodes.updateNode('group', { width });
        },
        { label: 'toggle' },
      );
    }
    await undo();
    expect(page.nodes()[0]?.position).toEqual(before.nodes[0]?.position);
  });
});

describe('what is a step', () => {
  const rename = ({ flow }: Opened, label: string, id = 'a') => {
    flow.runtime.transactions.transact(
      () => {
        flow.runtime.nodes.updateNodeData(id, { label });
      },
      { label: 'rename' },
    );
  };

  it('drops the oldest one beyond the limit', async () => {
    const opened = await open(OnFlow);
    const { page, undo, canUndo } = opened;
    page.limit.set(2);
    await opened.flow.settle();
    for (const label of ['1', '2', '3']) rename(opened, label);
    await undo();
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: '1' });
    expect(canUndo()).toBe(false);
    page.limit.set(0);
    await opened.flow.settle();
    rename(opened, '4');
    expect(canUndo()).toBe(false);
  });

  it('is decided by a filter on origin and label', async () => {
    const opened = await open(OnFlow);
    const { page, flow, undo, canUndo } = opened;
    page.filter.set(({ meta }) => meta.origin === 'user' && meta.label !== 'connect');
    await flow.settle();
    rename(opened, 'by the application');
    await flow.connect({ source: 'a', target: 'o' });
    expect(canUndo()).toBe(false);
    await flow.node('a').drag({ x: 40, y: 0 });
    await undo();
    expect(canUndo()).toBe(false);
    expect(page.nodes()[0]).toMatchObject({ position: { x: 0, y: 0 }, data: { label: 'by the application' } });
    expect(page.edges()).toHaveLength(3);
  });

  it('is several transactions when the rule joins them', async () => {
    const opened = await open(Grouped);
    const { page, flow, undo, redo, canUndo } = opened;
    const before = stateOf(page);
    for (const label of ['n', 'ne', 'new']) rename(opened, label);
    await flow.node('b').drag({ x: 0, y: 10 });
    rename(opened, 'other');
    await undo();
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'new' });
    await undo();
    expect(stateOf(page)).toEqual(before);
    expect(canUndo()).toBe(false);
    await redo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'new' });
    // What was brought back is over: the next one is a step of its own.
    rename(opened, 'later');
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'new' });
  });

  it('restores the order when the joined transactions add and remove', async () => {
    const { page, flow, undo } = await open(Grouped);
    const before = stateOf(page);
    const { transactions } = flow.runtime;
    const [, o] = before.nodes;
    if (!o) throw new Error('No node.');
    transactions.commit({ nodeChanges: [{ id: 'o', type: 'remove' }] }, { label: 'x' });
    transactions.commit({ nodeChanges: [{ id: 'group', type: 'remove' }] }, { label: 'x' });
    transactions.commit({ nodeChanges: [{ id: 'o', type: 'add', item: o }] }, { label: 'x' });
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'b', 'child', 'o']);
    await undo();
    expect(stateOf(page)).toEqual(before);
  });

  it('is one for what the user types into one field without a pause', async () => {
    const { page, flow, undo, canUndo } = await open(OnFlow);
    const type = (data: Record<string, unknown>) =>
      flow.runtime.transactions.commit({ nodeChanges: [{ id: 'a', type: 'data', data }] }, { origin: 'user' });
    for (const label of ['n', 'ne', 'new']) {
      type({ label });
      await flow.advance(30);
    }
    type({ size: 1 });
    await flow.advance(1000);
    type({ size: 12 });
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'new', size: 1 });
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'new' });
    await undo();
    expect(page.nodes()[0]?.data).toEqual({ label: 'A' });
    expect(canUndo()).toBe(false);
  });

  it('is one for an arrow key that is held', async () => {
    const { page, flow, undo, canUndo } = await open(OnFlow);
    await flow.node('a').click();
    for (let press = 0; press < 5; press += 1) {
      await flow.runtime.commands.execute('selection.move', { x: 1, y: 0 });
      await flow.advance(30);
    }
    expect(page.nodes()[0]?.position.x).toBe(5);
    await flow.advance(1000);
    await flow.runtime.commands.execute('selection.move', { x: 1, y: 0 });
    await undo();
    expect(page.nodes()[0]?.position.x).toBe(5);
    await undo();
    expect(page.nodes()[0]?.position.x).toBe(0);
    expect(canUndo()).toBe(false);
  });
});

describe('the directive', () => {
  it.each([OnFlow, OnProvider])('gives buttons, commands and keys the same history', async (type) => {
    const { page, root, flow } = await open(type);
    const button = (name: string) => root.querySelector<HTMLButtonElement>(`.${name}`);
    expect([button('undo')?.disabled, button('redo')?.disabled]).toEqual([true, true]);
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(button('undo')?.disabled).toBe(false);
    button('undo')?.click();
    await flow.settle();
    expect(page.nodes()[0]?.position.x).toBe(0);
    expect([button('undo')?.disabled, button('redo')?.disabled]).toEqual([true, false]);
    await flow.press('Control+Shift+z');
    expect(page.nodes()[0]?.position.x).toBe(40);
    await flow.press('Control+z');
    expect(page.nodes()[0]?.position.x).toBe(0);
    await flow.press('Control+y');
    expect(page.nodes()[0]?.position.x).toBe(40);
  });

  it('forgets everything with clear', async () => {
    const { flow, fixture, undo, canUndo, canRedo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.node('b').drag({ x: 40, y: 0 });
    await undo();
    expect([canUndo(), canRedo()]).toEqual([true, true]);
    const tools = fixture.debugElement.query((element) => element.name === 'app-tools');
    (tools.componentInstance as { history: { clear(): void } }).history.clear();
    expect([canUndo(), canRedo()]).toEqual([false, false]);
  });

  it('says that its keys need the provider, where there is one', async () => {
    const report = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { page, flow, undo } = await open(InsideProvider);
    expect(report.mock.calls.flat().join()).toContain('provides key bindings');
    report.mockRestore();
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.press('Control+z');
    expect(page.nodes()[0]?.position.x).toBe(40);
    await undo();
    expect(page.nodes()[0]?.position.x).toBe(0);
  });

  it('takes its commands away with it', async () => {
    const { flow, fixture } = await open(OnProvider);
    const { commands } = flow.runtime;
    expect(commands.list().map(({ id }) => id)).toContain('history.undo');
    const provider = fixture.debugElement.children[0];
    let ended = false;
    provider?.injector.get(DestroyRef).onDestroy(() => (ended = true));
    fixture.destroy();
    expect(ended).toBe(true);
    expect(commands.list().map(({ id }) => id)).not.toContain('history.undo');
  });
});
