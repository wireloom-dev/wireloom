import { Component, Directive, ViewEncapsulation } from '@angular/core';
import { Wireloom, provideWireloom, type NodeChangeset } from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { OnFlow, Page, fakeClipboard, open, start, takeAway } from './clipboard-page.test-d';
import { WlClipboard } from './public-api';

beforeEach(() => {
  fakeClipboard();
});
afterEach(takeAway);

it('a paste, a duplicate and a cut are one step each, which its inverse takes back', async () => {
  const { page, flow, steps, select, run } = await open(OnFlow);
  await select('group', 'b');
  const shape = () => ({
    nodes: page.nodes().map(({ id, selected }) => [id, Boolean(selected)]),
    edges: page.edges().map(({ id, selected }) => [id, Boolean(selected)]),
  });
  const before = shape();
  await run('copy');
  for (const act of ['paste', 'duplicate', 'cut'] as const) {
    await run(act);
    expect(shape()).not.toEqual(before);
    const [step, ...more] = steps.splice(0);
    expect(more).toEqual([]);
    flow.runtime.transactions.commit(step?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    steps.length = 0;
    expect(shape()).toEqual(before);
  }
});

it('a part goes from one flow to the other on a page', async () => {
  const one = await open(OnFlow);
  const two = await start(OnFlow);
  await one.select('group');
  await one.run('copy');
  const result = await two.run('paste');
  expect(one.page.nodes()).toHaveLength(5);
  expect(two.page.nodes()).toHaveLength(8);
  expect(new Set(two.page.nodes().map(({ id }) => id)).size).toBe(8);
  expect(result?.edges).toHaveLength(1);
});

@Component({
  imports: [WlClipboard, Wireloom],
  template: `<wire-loom
    wlClipboard
    controlled
    [nodes]="nodes()"
    (nodeChanges)="told.push(changes($event))"
    [(edges)]="edges"
  />`,
  encapsulation: ViewEncapsulation.None,
})
class Controlled extends Page {
  readonly told: string[][] = [];
  readonly changes = (set: NodeChangeset) => set.toArray().map(({ type }) => type);
}

it('a controlled flow is told, and decides', async () => {
  const { page, flow, run } = await open(Controlled);
  page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id === 'a' })));
  await flow.settle();
  expect((await run('copy'))?.nodes).toEqual(['a']);
  page.told.length = 0;
  await run('paste');
  expect(page.told).toEqual([['add', 'select']]);
  expect(page.nodes()).toHaveLength(5);
});

let tools: ReturnType<typeof injectFlowTools> | undefined;
@Directive({ selector: '[appBridge]' })
class Bridge {
  constructor() {
    tools = injectFlowTools();
  }
}
@Component({
  imports: [Bridge, WlClipboard, Wireloom],
  providers: [provideWireloom(withAgentTools())],
  template: `<wire-loom appBridge wlClipboard [(nodes)]="nodes" [(edges)]="edges" />`,
  encapsulation: ViewEncapsulation.None,
})
class Served extends Page {}

it('an agent has the same commands, and what it pastes is marked as its own', async () => {
  const { page, flow, steps, select } = await open(Served);
  await select('a');
  const call = async (name: string, input: unknown = {}) => {
    const result = await tools?.call(name, input);
    await flow.settle();
    return result;
  };
  expect(await call('clipboard_copy')).toMatchObject({ ok: true, result: { nodes: ['a'], edges: [] } });
  expect(await call('clipboard_paste', { position: { x: 0, y: 'far' } })).toMatchObject({ ok: false });
  expect(await call('clipboard_paste', { position: { x: 0, y: 900 } })).toMatchObject({ ok: true });
  expect(await call('clipboard_duplicate')).toMatchObject({ ok: true });
  expect(page.nodes()).toHaveLength(7);
  expect(steps.map(({ meta }) => meta.origin)).toEqual(['agent', 'agent']);
});
