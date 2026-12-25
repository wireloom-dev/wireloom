# WP-170: a public `provideFlow()`, so the component around a flow can call `injectFlow()`

Status: done
Requested by: agent-170 on 2026-12-24
Blocks: `injectFlow()` in the component whose template contains the flow, with public API; the identity test of `#flow="wireloom"` and of a panel in US-170-02 and US-170-04

## Need

A component cannot inject what an element in its own template provides. It works when the component provides the services of the flow itself: the flow in its template takes them over, as it does under `<wl-flow-provider>`. The function that does this, `provideFlowScope({ adopt: false })`, is not exported. `api/conformance.spec.ts` › "returns the value of the flow around it, everywhere in Around" proves the mechanism for every inject function with the internal one.

Until then an application has `viewChild()`, `(init)` or a `<wl-flow-provider>` around the component.

The kit is the other half: `#flow="wireloom"`, `(init)` of `<wire-loom>` and `<wl-panel>` belong to `@wireloom/core`, which the specs of the primitives cannot import. The spec below covers them.

## Smallest change that would work

Tried on this branch and reverted; all tests pass. The name is new, so it needs a line in the glossary next to `provideWireloom()`, and `pnpm api:update`.

```diff
diff --git a/packages/core/src/lib/flow/instance.spec.ts b/packages/core/src/lib/flow/instance.spec.ts
new file mode 100644
index 0000000..b21006b
--- /dev/null
+++ b/packages/core/src/lib/flow/instance.spec.ts
@@ -0,0 +1,40 @@
+import { Component, viewChild } from '@angular/core';
+import { TestBed } from '@angular/core/testing';
+import type { Edge, Node } from '@wireloom/kernel';
+import { injectFlow, provideFlow, type WireloomInstance } from '@wireloom/primitives';
+import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
+import { Panel } from '../panel';
+import { Wireloom } from './wireloom';
+
+@Component({ selector: 'app-tool', template: '' })
+class Tool {
+  readonly flow = injectFlow();
+}
+
+@Component({
+  imports: [Panel, Tool, Wireloom],
+  providers: [provideFlow()],
+  template: `
+    <wire-loom #flow="wireloom" [nodes]="nodes" [edges]="edges" (init)="heard.push($event)">
+      <wl-panel position="top-left"><app-tool /></wl-panel>
+    </wire-loom>
+  `,
+})
+class Editor {
+  readonly nodes: Node[] = [{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'a' } }];
+  readonly edges: Edge[] = [];
+  readonly heard: WireloomInstance[] = [];
+  readonly flow = injectFlow();
+  readonly kit = viewChild.required<Wireloom>('flow');
+  readonly tool = viewChild.required(Tool);
+}
+
+it('is one instance for the component around <wire-loom>, its reference, (init) and a panel', async () => {
+  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
+  const fixture = TestBed.createComponent(Editor);
+  await FlowHarness.find(fixture).settle();
+  const { flow, heard, kit, tool } = fixture.componentInstance;
+  expect(heard).toHaveLength(1);
+  for (const other of [kit().instance, tool().flow, heard[0]]) expect(other).toBe(flow);
+  expect(flow.getNodes().map(({ id }) => id)).toEqual(['a']);
+});
diff --git a/packages/primitives/src/lib/scope/index.ts b/packages/primitives/src/lib/scope/index.ts
index a9d7939..0f43371 100644
--- a/packages/primitives/src/lib/scope/index.ts
+++ b/packages/primitives/src/lib/scope/index.ts
@@ -2 +2,2 @@ export { FlowProvider } from './flow-provider';
 export { injectFlowRuntime, type FlowRuntime } from './flow-runtime';
+export { provideFlow } from './provide-flow';
diff --git a/packages/primitives/src/lib/scope/provide-flow.ts b/packages/primitives/src/lib/scope/provide-flow.ts
new file mode 100644
index 0000000..7a53d1b
--- /dev/null
+++ b/packages/primitives/src/lib/scope/provide-flow.ts
@@ -0,0 +1,17 @@
+import type { Provider } from '@angular/core';
+import { provideFlowScope } from './provide-flow-scope';
+
+/**
+ * The services of the flow in the template of a component, for the component itself: the flow takes them over.
+ *
+ * @example
+ * ```ts
+ * @Component({ imports: [Wireloom], providers: [provideFlow()], template: '<wire-loom [(nodes)]="nodes" />' })
+ * class Editor {
+ *   private readonly flow = injectFlow();
+ * }
+ * ```
+ */
+export function provideFlow(): Provider[] {
+  return provideFlowScope({ adopt: false });
+}
```

`api/conformance.spec.ts` then uses `provideFlow()` in place of `provideFlowScope({ adopt: false })`.

## Alternatives considered

- Nothing: the documentation shows `viewChild(Wireloom)` and `.instance`, which is not there in the constructor.
- Exporting `provideFlowScope`: its option `adopt` is a detail of the flow element.
- The core spec without `provideFlow()`: take out `providers` and the field `flow`, and compare the other three.

## Meanwhile

Everything else is done. The report names the parts that wait.

## Outcome

Accepted 2026-12-24 as proposed, with the core spec, a line in the glossary and the API golden.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md` and `packages/core/src/lib/flow/instance.spec.ts`.
