# WP-304: an element that is deselected gives the focus back

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

A click with the multi-selection key on a selected node or edge deselects it. React Flow also takes the focus from it (`handleNodeClick` in `components/Nodes/utils.ts`; `EdgeWrapper`, `onEdgeClick`). Here it keeps the focus, so the next arrow key or Enter acts on the element that the user has just left. The same happens when a drag with the key begins on a selected node.

Scenarios: `selection: several with the key, and one off again`, `selection: an edge and a node with the key`, and seed 37.

## Smallest change that would work

`packages/primitives/src/lib/selection/start-selection.ts`, in the handler of the click (`elements` is `inject(ElementRegistry)`):

```diff
     transactions.commit(changes, { origin: 'user' });
+    if (target.kind === 'pane') return;
+    const { id } = target.kind === 'node' ? target.node : target.edge;
+    // As upstream, an element that a click deselects gives the focus back.
+    const isDeselected = [...changes.nodeChanges, ...changes.edgeChanges].some(
+      (change) => change.id === id && !change.selected,
+    );
+    if (isDeselected) (elements.elementOf(target.kind, id) as HTMLElement | SVGElement | null)?.blur();
```

`packages/primitives/src/lib/drag/drag.ts`, in `select`:

```diff
-      this.live.update(selectOnDragStart(selected, node, options));
+      const changes = selectOnDragStart(selected, node, options);
+      this.live.update(changes);
+      // As upstream, an element that is deselected gives the focus back.
+      if (changes.nodeChanges.some((change) => change.id === id && !change.selected)) this.flow.blur(id);
```

and `drag-flow.ts` (`elements` is `inject(ElementRegistry)`):

```diff
+  /** Takes the focus from a node. */
+  blur(id: string): void {
+    (this.elements.elementOf('node', id) as HTMLElement | SVGElement | null)?.blur();
+  }
```

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Keep the focus and record it. The focus ring then stays on an element that looks deselected, and the arrow keys start with it.

## Meanwhile

`deselecting-keeps-the-focus` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied, with one function for the click and the drag (`utils/blur-deselected.ts`). Test: `selection.spec.ts`, with the multi-selection key that deselects gives the focus back.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/utils/blur-deselected.ts`.
