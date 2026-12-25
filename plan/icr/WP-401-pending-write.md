# WP-401: one more test when the branch is merged

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: nothing in the brief; the undo half of the lost-write fix is not guarded until then

## Need

When a handler writes the bound array and calls undo right after, before a render, this branch loses the write of the application. `main` repairs that since `c91e0f6` (ADR-0031), which came after my one merge of `main`. The plugin is ready for it: undo starts with an empty `transact()`, which lets the write come in. In a trial merge, which I took back, the test below passed for both pages; without the fix it fails.

A test that fails on this branch cannot be committed, and I did not commit it as skipped.

## Smallest change that would work

With the merge of this branch, or right after it, add this to `packages/plugins/history/history-with-others.spec.ts`, in "undo after the application has written its array":

```ts
it.each([OnFlow, OneWay])('keeps what the application wrote right before the undo', async (type) => {
  const { page, flow, undo, redo } = await open(type);
  await flow.node('a').drag({ x: 40, y: 0 });
  page.nodes.update((nodes) => nodes.map((node) => (node.id === 'b' ? { ...node, className: 'mine' } : node)));
  await undo();
  expect(nodeOf(page, 'a')?.position.x).toBe(0);
  expect(nodeOf(page, 'b')?.className).toBe('mine');
  await redo();
  expect(nodeOf(page, 'a')?.position.x).toBe(40);
  expect(nodeOf(page, 'b')?.className).toBe('mine');
});
```

## Alternatives considered

Let me merge `main` a second time; then I add the test here.

## Meanwhile

Writes that have been rendered before the undo are tested with `[(nodes)]`, with `[nodes]` and `(nodesChange)`, with `[nodes]` alone and with `defaultNodes`.

## Outcome

Accepted 2026-12-24. `main` with the lost-write fix is merged into the branch, and the test is in `history-with-others.spec.ts`, "keeps what the application wrote right before the undo".

Done, checked in the review of WP-310: see `packages/plugins/history/history-with-others.spec.ts`.
