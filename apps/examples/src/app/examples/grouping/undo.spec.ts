// Plugins do not import each other, not even in a spec, so groups meet undo and the clipboard on this page.
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import GroupingExpandCollapse from './grouping-expand-collapse/grouping-expand-collapse';

async function open() {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const flow = FlowHarness.find(TestBed.createComponent(GroupingExpandCollapse));
  await flow.settle();
  const { commands, nodes, edges, selection } = flow.runtime;
  return {
    flow,
    selection,
    run: async (id: string, input?: unknown) => {
      const result = await commands.execute(id, input);
      await flow.settle();
      return result;
    },
    // Without the selection, which undo restores too.
    state: () =>
      JSON.parse(
        JSON.stringify({ nodes: nodes.list(), edges: edges.list() }, (key, value: unknown) =>
          key === 'selected' || key === 'dragging' ? undefined : value,
        ),
      ) as unknown,
    shown: () => nodes.list().flatMap(({ id, hidden }) => (hidden ? [] : [id])),
    lines: () => edges.list().flatMap(({ source, target, hidden }) => (hidden ? [] : [`${source}-${target}`])),
  };
}

it('undo takes back each command, and redo brings it back', async () => {
  const { run, state } = await open();
  const actions: [string, unknown][] = [
    ['group.create', { nodes: ['order', 'note'], data: { label: 'Start' } }],
    ['group.collapse', { nodes: ['payment'] }],
    ['group.expand', { nodes: ['payment'] }],
    ['group.collapse', { nodes: ['check'], by: 'edges' }],
    ['group.dissolve', { nodes: ['payment'] }],
  ];
  const states = [state()];
  for (const [command, input] of actions) {
    await run(command, input);
    states.push(state());
  }
  expect(new Set(states.map((each) => JSON.stringify(each))).size).toBe(5);
  for (const before of states.slice(0, -1).reverse()) {
    expect(await run('history.undo')).toBe(true);
    expect(state()).toEqual(before);
  }
  // Nothing but the commands was a step.
  expect(await run('history.undo')).toBeUndefined();
  for (const after of states.slice(1)) {
    expect(await run('history.redo')).toBe(true);
    expect(state()).toEqual(after);
  }
});

it('one undo takes back a drag together with the group it led into', async () => {
  const { flow, run, state } = await open();
  const before = state();
  await flow.node('note').drag({ x: 300, y: -120 });
  expect(flow.node('note').data().parentId).toBe('payment');
  const after = state();
  expect(await run('history.undo')).toBe(true);
  expect(state()).toEqual(before);
  await run('history.redo');
  expect(state()).toEqual(after);
});

it('a copy of a collapsed group is collapsed, opens on its own, and is one step', async () => {
  const { run, selection, shown, lines, state } = await open();
  await run('group.collapse', { nodes: ['payment'] });
  const before = state();
  const shownBefore = shown();
  const linesBefore = lines();
  selection.replace({ nodes: ['order', 'payment'] });
  const pasted = (await run('clipboard.duplicate')) as { nodes: string[] };
  expect(pasted.nodes).toHaveLength(5);
  expect(shown()).toHaveLength(shownBefore.length + 2);
  expect(lines()).toHaveLength(linesBefore.length + 1);
  expect(await run('group.expand', { nodes: selection.nodeIds() })).toHaveLength(1);
  expect(shown()).toHaveLength(shownBefore.length + 5);
  expect(lines()).toHaveLength(linesBefore.length + 3);
  // The original is closed as before.
  expect(shown()).not.toContain('check');
  await run('history.undo');
  await run('history.undo');
  expect(state()).toEqual(before);
});
