import { Component, Directive, ViewEncapsulation } from '@angular/core';
import { Wireloom, provideWireloom, withIdFactory, withKeymap } from '@wireloom/core';
import { OnFlow, OnProvider, Page, Tools, fakeClipboard, give, open, start, takeAway } from './clipboard-page.test-d';
import { WlClipboard, injectClipboard, type FlowClipboard } from './public-api';

let found: FlowClipboard | undefined;
@Directive({ selector: '[appFound]' })
class Found {
  constructor() {
    found = injectClipboard();
  }
}
@Component({
  imports: [Found, Tools, Wireloom],
  template: `<wire-loom [(nodes)]="nodes"><app-tools appFound /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class Without extends Page {}

@Component({
  imports: [Found, Tools, WlClipboard, Wireloom],
  template: `<wire-loom wlClipboard [(nodes)]="nodes"><app-tools appFound /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class WithClipboard extends Page {}

const nothing = { nodes: [], edges: [] };
let system: ReturnType<typeof fakeClipboard>;
beforeEach(() => {
  system = fakeClipboard();
});
afterEach(() => {
  takeAway();
  vi.restoreAllMocks();
});

describe('copy and paste', () => {
  it('adds the nodes with the edges between them, beside the originals, selected and as one step', async () => {
    const { page, steps, select, run, node, edge } = await open(OnFlow);
    await select('a', 'b');
    expect(await run('copy')).toEqual({ nodes: ['a', 'b'], edges: ['ab'] });
    expect(steps).toEqual([]);
    const { nodes, edges } = (await run('paste')) ?? { nodes: [], edges: [] };
    expect(steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([['user', 'paste']]);
    expect(nodes).toHaveLength(2);
    expect(edges).toHaveLength(1);
    expect(node(nodes[0])).toMatchObject({ position: { x: 20, y: 20 }, data: { label: 'A' }, selected: true });
    expect(node(nodes[1])?.position).toEqual({ x: 320, y: 20 });
    expect(edge(edges[0])).toMatchObject({ source: nodes[0], target: nodes[1] });
    expect(node('a')?.selected).toBeFalsy();
    expect(new Set(page.nodes().map(({ id }) => id)).size).toBe(7);
    expect(new Set(page.edges().map(({ id }) => id)).size).toBe(4);
  });

  it('keeps the hierarchy and the edges inside, also when only the parent is selected', async () => {
    const { select, run, node, edge } = await open(OnFlow);
    await select('group');
    expect(await run('copy')).toEqual({ nodes: ['group', 'one', 'two'], edges: ['inside'] });
    const { nodes, edges } = (await run('paste')) ?? { nodes: [], edges: [] };
    const [group, one, two] = nodes.map(node);
    expect(group).toMatchObject({ position: { x: 20, y: 220 }, width: 400 });
    expect(one).toMatchObject({ parentId: group?.id, extent: 'parent', position: { x: 20, y: 60 } });
    expect(two).toMatchObject({ parentId: group?.id, position: { x: 200, y: 60 } });
    expect(edges.map(edge)).toEqual([expect.objectContaining({ source: one?.id, target: two?.id, label: 'kept' })]);
  });

  it('puts a child without its parent on the top level, where it was seen', async () => {
    const { select, run, node } = await open(OnFlow);
    await select('one');
    await run('copy');
    const pasted = node((await run('paste'))?.nodes[0]);
    expect(pasted?.position).toEqual({ x: 40, y: 280 });
    expect(pasted).not.toHaveProperty('parentId');
    expect(pasted).not.toHaveProperty('extent');
  });

  it('does not cover one copy with the next', async () => {
    const { select, run, node } = await open(OnFlow);
    await select('a');
    await run('copy');
    const places: unknown[] = [];
    for (let time = 0; time < 3; time += 1) places.push(node((await run('paste'))?.nodes[0])?.position);
    expect(places).toEqual([
      { x: 20, y: 20 },
      { x: 40, y: 40 },
      { x: 60, y: 60 },
    ]);
  });

  it('puts the middle where the pointer is, in flow coordinates', async () => {
    const { page, flow, select, run, node } = await open(OnFlow);
    await flow.runtime.viewport.setViewport({ x: 100, y: 0, zoom: 2 });
    await select('a');
    await run('copy');
    const pane = flow.element.querySelector('.angular-flow__pane') ?? undefined;
    flow.driver.move({ x: 700, y: 400 }, { on: pane });
    const { width = 0, height = 0 } = flow.runtime.nodes.measured('a') ?? {};
    const middle = { x: 300 - width / 2, y: 200 - height / 2 };
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual(middle);
    // Again at the same place.
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual({ x: middle.x + 20, y: middle.y + 20 });
    page.placement.set('offset');
    await flow.settle();
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual({ x: 20, y: 20 });
  });

  it('stays on the grid', async () => {
    const { page, flow, select, run, node } = await open(OnFlow);
    page.snap.set(true);
    await select('a');
    await run('copy');
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual({ x: 30, y: 30 });
    const pane = flow.element.querySelector('.angular-flow__pane') ?? undefined;
    flow.driver.move({ x: 333, y: 222 }, { on: pane });
    const { x = NaN, y = NaN } = node((await run('paste'))?.nodes[0])?.position ?? {};
    expect([x % 15, y % 15]).toEqual([0, 0]);
  });

  it('goes to a position that is given', async () => {
    const { flow, select, run, node } = await open(OnFlow);
    await select('a');
    await run('copy');
    const { width = 0, height = 0 } = flow.runtime.nodes.measured('a') ?? {};
    const result = await flow.runtime.commands.execute('clipboard.paste', { position: { x: 1000, y: 500 } });
    await flow.settle();
    expect(node(result?.nodes[0])?.position).toEqual({ x: 1000 - width / 2, y: 500 - height / 2 });
  });

  it('takes the ids of the application, and never one that is there', async () => {
    const made: object[] = [];
    const factory = (kind: string, element: object) => {
      made.push(element);
      return kind === 'node' ? 'b' : 'ab';
    };
    const { select, run, edge } = await open(OnFlow, [provideWireloom(withIdFactory(factory))]);
    await select('a', 'b');
    await run('copy');
    expect(await run('paste')).toEqual({ nodes: ['b-2', 'b-3'], edges: ['ab-2'] });
    expect(edge('ab-2')).toMatchObject({ source: 'b-2', target: 'b-3' });
    expect(made.every((element) => !('id' in element))).toBe(true);
    expect(await run('paste')).toEqual({ nodes: ['b-4', 'b-5'], edges: ['ab-3'] });
  });

  it('keeps two edges between the same handles apart', async () => {
    const { page, select, run } = await open(OnFlow);
    page.edges.update((edges) => [...edges, { id: 'again', source: 'a', target: 'b' }]);
    await select('a', 'b');
    await run('copy');
    expect(new Set((await run('paste'))?.edges).size).toBe(2);
  });

  it('copies what is there at that moment, and shares only what cannot be copied', async () => {
    const { page, flow, select, run, node } = await open(OnFlow);
    const act = () => undefined;
    const day = new Date(0);
    page.nodes.update((nodes) =>
      nodes.map((each) => (each.id === 'a' ? { ...each, data: { list: [1], act, day } } : each)),
    );
    await select('a');
    await run('copy');
    (node('a')?.data['list'] as number[]).push(2);
    flow.runtime.nodes.updateNode('a', { position: { x: 900, y: 0 } });
    const [first, second] = [await run('paste'), await run('paste')].map((result) => node(result?.nodes[0]));
    expect(first).toMatchObject({ position: { x: 20, y: 20 }, data: { list: [1], act, day } });
    expect(first?.data['list']).not.toBe(second?.data['list']);
  });

  it('leaves out an edge the rules of the flow do not allow, and what an interceptor takes away', async () => {
    const { flow, select, run } = await open(OnFlow);
    await select('a', 'b');
    await run('copy');
    const stop = flow.runtime.transactions.guard({ canConnect: () => false });
    expect(await run('paste')).toMatchObject({ nodes: [expect.any(String), expect.any(String)], edges: [] });
    stop();
    flow.runtime.transactions.intercept((changes, next) => {
      next({ ...changes, nodeChanges: [], edgeChanges: [] });
    });
    expect(await run('paste')).toEqual({ nodes: [], edges: [] });
  });

  it('asks the filter of the application', async () => {
    const { page, flow, select, run, node } = await open(OnFlow);
    const outside: boolean[] = [];
    page.filter.set((content, from) => {
      outside.push(from);
      return { ...content, nodes: content.nodes.filter(({ id }) => id !== 'b') };
    });
    await select('a', 'b');
    await run('copy');
    const result = await run('paste');
    expect(result).toMatchObject({ nodes: [expect.any(String)], edges: [] });
    expect(node(result?.nodes[0])?.data).toEqual({ label: 'A' });
    page.filter.set(() => null);
    await flow.settle();
    expect(await run('paste')).toEqual({ nodes: [], edges: [] });
    expect(outside).toEqual([false]);
  });
});

describe('cut and duplicate', () => {
  it('cut copies and deletes in one step, and the first paste takes the place', async () => {
    const { page, steps, select, run, node } = await open(OnFlow);
    await select('group');
    expect(await run('cut')).toEqual({ nodes: ['group', 'one', 'two'], edges: ['inside', 'out'] });
    expect(steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([['user', 'cut']]);
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'b']);
    const pasted = await run('paste');
    expect(pasted?.nodes).toHaveLength(3);
    expect(node(pasted?.nodes[0])?.position).toEqual({ x: 0, y: 200 });
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual({ x: 20, y: 220 });
  });

  it('a paste does not cover the originals once the cut is taken back', async () => {
    const { flow, steps, select, run, node } = await open(OnFlow);
    await select('a');
    await run('cut');
    flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(node('a')).toBeDefined();
    expect(node((await run('paste'))?.nodes[0])?.position).toEqual({ x: 20, y: 20 });
  });

  it('cut leaves what cannot be deleted, and everything when beforeDelete says no', async () => {
    const { page, flow, steps, select, run } = await open(OnFlow);
    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'a' ? { ...node, deletable: false } : node)));
    await select('a', 'b');
    expect((await run('cut'))?.nodes).toEqual(['b']);
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'group', 'one', 'two']);
    expect((await run('paste'))?.nodes).toHaveLength(2);

    await select('group');
    flow.runtime.transactions.guard({ beforeDelete: () => Promise.resolve(false) });
    expect(await run('cut')).toEqual({ nodes: [], edges: [] });
    expect(steps).toEqual([]);
    expect((await run('paste'))?.nodes).toHaveLength(3);
  });

  it('cut does not delete a selected edge that is not in the clipboard', async () => {
    const { flow, select, run, edge } = await open(OnFlow);
    await select('one');
    flow.runtime.selection.select({ edges: ['ab'] });
    await flow.settle();
    await run('cut');
    expect(edge('ab')).toBeDefined();
  });

  it('duplicate is one step, leaves the clipboard alone and a child with its parent', async () => {
    const { steps, select, run, node } = await open(OnFlow);
    await select('a');
    await run('copy');
    const before = system.text;
    await select('one');
    const copy = node((await run('duplicate'))?.nodes[0]);
    expect(copy).toMatchObject({ parentId: 'group', extent: 'parent', position: { x: 40, y: 80 }, selected: true });
    expect(steps.map(({ meta }) => meta.label)).toEqual(['duplicate']);
    expect(system.text).toBe(before);
    expect(node((await run('paste'))?.nodes[0])?.data).toEqual({ label: 'A' });
  });
});

describe('the clipboard of the system', () => {
  it('is not needed: without one, and when it refuses, the flows of the page share a memory', async () => {
    const prepare = [
      () => {
        takeAway();
      },
      () => {
        give({});
      },
      () => {
        fakeClipboard().refuse = true;
      },
    ];
    for (const act of prepare) {
      act();
      const { select, run, fixture } = await start(OnFlow);
      await select('a', 'b');
      await run('copy');
      const other = await start(OnFlow);
      const result = await other.run('paste');
      expect(result).toMatchObject({ nodes: [expect.any(String), expect.any(String)], edges: [expect.any(String)] });
      expect(other.page.nodes()).toHaveLength(7);
      other.fixture.destroy();
      fixture.destroy();
    }
  });

  it('gives way to the memory when only the reading is refused', async () => {
    const { select, run } = await open(OnFlow);
    await select('a');
    await run('copy');
    system.refuse = true;
    expect((await run('paste'))?.nodes).toHaveLength(1);
  });

  it('wins over the memory once somebody has copied something else', async () => {
    const { page, select, run } = await open(OnFlow);
    await select('a');
    await run('copy');
    system.text = 'a sentence';
    expect(await run('paste')).toEqual({ nodes: [], edges: [] });
    expect(page.nodes()).toHaveLength(5);
  });

  it('is left alone when the application does not want it', async () => {
    const { page, flow, select, run } = await open(OnFlow);
    page.system.set(false);
    await flow.settle();
    await select('a');
    await run('copy');
    expect((await run('paste'))?.nodes).toHaveLength(1);
    expect([system.text, system.reads]).toEqual(['', 0]);
  });

  it('is not used for data JSON cannot hold', async () => {
    const { page, select, run, node } = await open(OnFlow);
    page.nodes.update((nodes) => nodes.map((each) => (each.id === 'a' ? { ...each, data: { big: 1n } } : each)));
    await select('a');
    await run('copy');
    expect(node((await run('paste'))?.nodes[0])?.data).toEqual({ big: 1n });
    expect(system.text).toBe('');
  });

  it('does not paste into a flow that has gone while the user was asked', async () => {
    const { fixture, flow, select, run, steps } = await open(OnFlow);
    await select('a');
    await run('copy');
    let answer: (text: string) => void = () => undefined;
    system.readText = () => new Promise((resolve) => (answer = resolve));
    const pasted = flow.runtime.commands.execute('clipboard.paste');
    await Promise.resolve();
    await Promise.resolve();
    fixture.destroy();
    answer(system.text);
    expect(await pasted).toEqual({ nodes: [], edges: [] });
    expect(steps).toEqual([]);
  });
});

describe('the keys', () => {
  it.each([OnFlow, OnProvider])('run the commands', async (type) => {
    const { page, flow, select } = await open(type);
    const press = async (key: string) => {
      await flow.press(key);
      // The clipboard answers a little later.
      await vi.waitFor(() => {
        expect(true).toBe(true);
      });
      await flow.settle();
    };
    await select('a');
    await press('Control+c');
    await press('Control+v');
    await vi.waitFor(() => {
      expect(page.nodes()).toHaveLength(6);
    });
    await flow.settle();
    await press('Control+d');
    await vi.waitFor(() => {
      expect(page.nodes()).toHaveLength(7);
    });
    await flow.settle();
    await press('Control+x');
    await vi.waitFor(() => {
      expect(page.nodes()).toHaveLength(6);
    });
  });

  it('belong to the browser in a text field, with a text selected, and with nothing to copy', async () => {
    const { page, root, select } = await open(OnFlow);
    const heard = (key: string, on: Element = root.querySelector('.angular-flow__pane') ?? root) => {
      const event = new KeyboardEvent('keydown', {
        key,
        code: `Key${key.toUpperCase()}`,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      on.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Control', code: 'ControlLeft', ctrlKey: true, bubbles: true }),
      );
      // jsdom does not take the window of the test for one.
      Object.defineProperty(event, 'view', { value: window });
      on.dispatchEvent(event);
      for (const [name, code] of [
        [key, `Key${key.toUpperCase()}`],
        ['Control', 'ControlLeft'],
      ])
        on.dispatchEvent(new KeyboardEvent('keyup', { key: name ?? '', code: code ?? '', bubbles: true }));
      return event.defaultPrevented;
    };
    expect(heard('c')).toBe(false);
    await select('a');
    const field = root.querySelector('input') ?? root;
    expect(['c', 'x', 'v', 'd'].map((key) => heard(key, field))).toEqual([false, false, false, false]);
    const selection = { toString: () => 'words' } as Selection;
    const spy = vi.spyOn(window, 'getSelection').mockReturnValue(selection);
    expect([heard('c'), heard('x')]).toEqual([false, false]);
    spy.mockRestore();
    expect(system.text).toBe('');
    expect(heard('c')).toBe(true);
    expect(system.text).toContain('wireloom/elements');
    expect(page.nodes()).toHaveLength(5);
  });

  it('can be bound anew', async () => {
    const { flow, select } = await open(OnFlow, [
      provideWireloom(withKeymap({ 'Mod+c': null, 'Mod+k': 'clipboard.copy' })),
    ]);
    await select('a');
    await flow.press('Control+c');
    expect(system.text).toBe('');
    await flow.press('Control+k');
    expect(system.text).not.toBe('');
  });
});

describe('injectClipboard()', () => {
  it.each([OnFlow, OnProvider])('drives buttons that are off while there is nothing to do', async (type) => {
    takeAway();
    const { page, root, flow, select } = await open(type);
    const button = (name: string) => root.querySelector<HTMLButtonElement>(`.${name}`);
    expect([button('copy')?.disabled, button('paste')?.disabled]).toEqual([true, true]);
    await select('a');
    button('copy')?.click();
    await flow.settle();
    expect([button('copy')?.disabled, button('paste')?.disabled]).toEqual([false, false]);
    button('paste')?.click();
    await vi.waitFor(() => {
      expect(page.nodes()).toHaveLength(6);
    });
  });

  it('does nothing when no node is selected', async () => {
    const { page } = await open(WithClipboard);
    const all = await Promise.all([found?.copy(), found?.cut(), found?.duplicate()]);
    expect(all).toEqual([nothing, nothing, nothing]);
    expect(page.nodes()).toHaveLength(5);
    expect(system.text).toBe('');
  });

  it('has nothing to copy while the flow has no wlClipboard', async () => {
    const { root } = await open(Without);
    const tools = root.querySelectorAll<HTMLButtonElement>('button');
    expect([...tools].every(({ disabled }) => disabled)).toBe(true);
    const all = await Promise.all([found?.copy(), found?.cut(), found?.paste(), found?.duplicate()]);
    expect(all).toEqual([nothing, nothing, nothing, nothing]);
  });
});
