# WP-140: six specs expect a flow in which a click selects nothing

Status: done
Requested by: agent-140 on 2026-12-23
Blocks: the gate `tests and coverage` of this branch

## Need

A click selects now, the pane has its state classes, and a flow reads the keys when it starts. Specs of other packages count on the stubs:

- `flow/wl-flow.spec.ts` (4), `keyboard/default-keymap.spec.ts` (1) and `wireloom.spec.ts` (1): their fakes lack a member that every flow uses now.
- `node/node-events.spec.ts` (1), `resize/resize.spec.ts` (1) and `resize/resize.browser.spec.ts` (1): the click they make selects the node.
- `wireloom.spec.ts` (1): the pane has the class `draggable`, as upstream.

## Smallest change that would work

Tried on this branch, together with [WP-140-select-before-events](WP-140-select-before-events.md): all unit and browser tests of the primitives and the kit pass. It is not committed, because the files are not of this package.

```diff
diff --git a/packages/core/src/lib/flow/wireloom.spec.ts b/packages/core/src/lib/flow/wireloom.spec.ts
index 7216a12..9ad5a55 100644
--- a/packages/core/src/lib/flow/wireloom.spec.ts
+++ b/packages/core/src/lib/flow/wireloom.spec.ts
@@ -32,7 +32,7 @@ describe('<wire-loom>', () => {
     const { element } = await render(Page);
     expect(outline(element('wire-loom'))).toEqual([
       'renderer container',
-      '  wl-pane pane',
+      '  wl-pane pane draggable',
       '    wl-viewport viewport xyflow__viewport container',
       '      viewport-back',
       '      wl-edge-layer edges',
@@ -69,7 +69,10 @@ describe('<wire-loom>', () => {
         provide: FLOW_OVERRIDES,
         useValue: [
           { provide: ConnectionState, useValue: fake(ConnectionState, { connection }) },
-          { provide: SelectionState, useValue: fake(SelectionState, { rect, boxActive }) },
+          {
+            provide: SelectionState,
+            useValue: fake(SelectionState, { rect, boxActive, setBoxActive: () => undefined }),
+          },
         ],
       },
     ]);
diff --git a/packages/primitives/src/lib/flow/wl-flow.spec.ts b/packages/primitives/src/lib/flow/wl-flow.spec.ts
index 742ece5..674c96d 100644
--- a/packages/primitives/src/lib/flow/wl-flow.spec.ts
+++ b/packages/primitives/src/lib/flow/wl-flow.spec.ts
@@ -63,6 +63,8 @@ const fakes = {
         return ending('input');
       },
       onTarget: () => () => undefined,
+      onKey: () => () => undefined,
+      onFocus: () => () => undefined,
     }),
   ],
 };
diff --git a/packages/primitives/src/lib/keyboard/default-keymap.spec.ts b/packages/primitives/src/lib/keyboard/default-keymap.spec.ts
index ead5350..f8a5f5b 100644
--- a/packages/primitives/src/lib/keyboard/default-keymap.spec.ts
+++ b/packages/primitives/src/lib/keyboard/default-keymap.spec.ts
@@ -522,7 +522,7 @@ describe('the keys of a page', () => {
   });
 
   it('go to a keymap of the application', async () => {
-    const own = fake(Keymap);
+    const own = fake(Keymap, { isActive: () => signal(false) });
     const { fixture } = await render(Flow, [
       { provide: FLOW_OVERRIDES, useValue: [{ provide: Keymap, useValue: own }] },
     ]);
diff --git a/packages/primitives/src/lib/node/node-events.spec.ts b/packages/primitives/src/lib/node/node-events.spec.ts
index 7ea8499..967078a 100644
--- a/packages/primitives/src/lib/node/node-events.spec.ts
+++ b/packages/primitives/src/lib/node/node-events.spec.ts
@@ -39,11 +39,11 @@ class Inside {
 })
 class Page {
   readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0)]);
-  readonly heard: { name: string; payload: NodeEvent }[] = [];
+  readonly heard: { name: string; payload: NodeEvent; known: Node | undefined }[] = [];
   readonly inside = viewChild.required(Inside);
   readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
   hear(name: string, payload: NodeEvent): void {
-    this.heard.push({ name, payload });
+    this.heard.push({ name, payload, known: this.nodes()[0] });
   }
 }
 
@@ -86,10 +86,10 @@ describe('the outputs about nodes', () => {
     expect(heard).toContain('Click');
     expect(heard[0]).toBe('MouseEnter');
     expect(heard.at(-1)).toBe('MouseLeave');
-    for (const { payload } of component.heard) {
+    for (const { payload, known } of component.heard) {
       expect(Object.keys(payload).sort()).toEqual(['event', 'node']);
       expect(payload.event).toBeInstanceOf(MouseEvent);
-      expect(payload.node).toBe(component.nodes()[0]);
+      expect(payload.node).toBe(known);
     }
   });
 
diff --git a/packages/primitives/src/lib/resize/resize.browser.spec.ts b/packages/primitives/src/lib/resize/resize.browser.spec.ts
index 2037bbd..9caef16 100644
--- a/packages/primitives/src/lib/resize/resize.browser.spec.ts
+++ b/packages/primitives/src/lib/resize/resize.browser.spec.ts
@@ -101,6 +101,7 @@ describe('wlResizeControl in a browser', () => {
     await mouse('mousePressed', x, y);
     await mouse('mouseReleased', x, y);
     expect([component.clicks, component.pressed]).toEqual([1, 1]);
-    expect(done).toEqual([]);
+    // The click selects the node, and nothing is resized.
+    expect(done).toMatchObject([{ meta: { origin: 'user' }, nodeChanges: [{ type: 'select' }] }]);
   });
 });
diff --git a/packages/primitives/src/lib/resize/resize.spec.ts b/packages/primitives/src/lib/resize/resize.spec.ts
index 8e9a3b4..0e37553 100644
--- a/packages/primitives/src/lib/resize/resize.spec.ts
+++ b/packages/primitives/src/lib/resize/resize.spec.ts
@@ -210,16 +210,16 @@ describe('a resize', () => {
     expect(committed).toEqual([]);
   });
 
-  it('without a movement is told, writes nothing, and is a click on the node', async () => {
+  it('without a movement is told, resizes nothing, and is a click on the node, which selects it', async () => {
     const { component, committed, input, on } = await page();
     const before = component.nodes();
     input.down({ x: 0, y: 0 }, on('free right'));
     expect(component.log).toEqual([]);
     input.up();
     expect(component.log).toEqual(['start 100 100 100 40', 'end 100 100 100 40', 'click free']);
-    expect(component.changes).toEqual([]);
-    expect(committed).toEqual([]);
-    expect(component.nodes()).toEqual(before);
+    expect(component.changes).toEqual([[{ id: 'free', type: 'select', selected: true }]]);
+    expect(committed).toHaveLength(1);
+    expect(component.nodes().map((node) => ({ ...node, selected: undefined }))).toEqual(before);
   });
 
   it('that changed nothing writes nothing', async () => {
```

## Alternatives considered

- Reading the keys only when something is clicked, so that the fakes need less: the pane needs them for its classes from the start.

## Meanwhile

These tests fail on this branch, and no others.

## Outcome

Accepted 2026-12-23, as proposed.

Done, checked in the review of WP-310: see `packages/core/src/lib/flow/wireloom.spec.ts`.
