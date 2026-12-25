# WP-400: say when a flow does not see an extension

Status: done
Requested by: agent-400 on 2026-12-24
Blocks: nothing; it saves every plugin user an hour

## Need
With `<wl-flow-provider>` around a flow, the provider makes the services of the flow. What a directive or a component on the element of the flow provides (a drag modifier, a command, an edge layer, a spatial index) is then ignored without a word. Tried with a drag modifier, an edge path and an edge layer. An edge path is worse than ignored: it is drawn, because the edges read it from their own injector, and `edgesAt()` finds the default path instead.

## Smallest change that would work
A report in development that names the token and says where to put the directive. Measured on `main` at dd84edf: `application` 86,252 to 86,254 B, so 2 B. It lives in `scope/`, which `perf/first-render` changes too (another line of the same file).

```diff
diff --git a/packages/primitives/src/lib/scope/ignored-extensions.spec.ts b/packages/primitives/src/lib/scope/ignored-extensions.spec.ts
new file mode 100644
index 0000000..5a9c914
--- /dev/null
+++ b/packages/primitives/src/lib/scope/ignored-extensions.spec.ts
@@ -0,0 +1,48 @@
+import { Component, Directive } from '@angular/core';
+import { TestBed } from '@angular/core/testing';
+import { LinearIndex } from '@wireloom/kernel';
+import { provideNodeBehavior, provideWireloom, withDragModifiers, withSpatialIndex } from '../config';
+import { WlFlow } from '../flow';
+import { FlowProvider } from './flow-provider';
+
+@Directive({ selector: '[appSnap]', providers: [provideWireloom(withDragModifiers((positions) => positions))] })
+class Snap {}
+@Directive({ selector: '[appIndex]', providers: [provideWireloom(withSpatialIndex(() => new LinearIndex()))] })
+class Index {}
+@Directive({ selector: '[appNodes]', providers: [provideNodeBehavior(() => undefined)] })
+class Nodes {}
+
+@Component({
+  imports: [FlowProvider, Index, Nodes, Snap, WlFlow],
+  template: '<wl-flow-provider><div wlFlow appIndex appNodes appSnap></div></wl-flow-provider>',
+})
+class Inside {}
+@Component({
+  imports: [FlowProvider, Index, Nodes, Snap, WlFlow],
+  template: '<wl-flow-provider appIndex appNodes appSnap><div wlFlow></div></wl-flow-provider>',
+})
+class OnProvider {}
+@Component({ imports: [Index, Snap, WlFlow], template: '<div wlFlow appIndex appSnap></div>' })
+class Alone {}
+
+describe('extensions a flow does not see', () => {
+  beforeEach(() => {
+    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
+  });
+  afterEach(() => {
+    vi.restoreAllMocks();
+  });
+
+  it('are named when a directive on the flow provides them inside <wl-flow-provider>', async () => {
+    await TestBed.createComponent(Inside).whenStable();
+    const said = vi.mocked(console.warn).mock.calls.map(([line]) => String(line));
+    expect(said).toHaveLength(2);
+    expect(said[0]).toMatch(/ignored-extension: .*provides drag modifiers.* on <wl-flow-provider>\.$/);
+    expect(said[1]).toContain('provides spatial index');
+  });
+
+  it.each([OnProvider, Alone])('are no problem anywhere else', async (page) => {
+    await TestBed.createComponent(page).whenStable();
+    expect(console.warn).not.toHaveBeenCalled();
+  });
+});
diff --git a/packages/primitives/src/lib/scope/ignored-extensions.ts b/packages/primitives/src/lib/scope/ignored-extensions.ts
new file mode 100644
index 0000000..d225226
--- /dev/null
+++ b/packages/primitives/src/lib/scope/ignored-extensions.ts
@@ -0,0 +1,35 @@
+import { InjectionToken, inject } from '@angular/core';
+import { FlowDiagnostics } from '../contracts';
+import * as tokens from '../tokens';
+import type { FlowScope } from './flow-scope';
+
+/** Read by the nodes and edges themselves, which are below the element of the flow, or set by the library on it. */
+const reached: ReadonlySet<unknown> = new Set([
+  tokens.NODE_BEHAVIORS,
+  tokens.EDGE_BEHAVIORS,
+  tokens.EDGE_CONTEXT,
+  tokens.FLOW_ID,
+  tokens.FLOW_INSTANCE,
+  tokens.NODE_CONTEXT,
+  tokens.NODE_ID,
+]);
+
+/**
+ * Development only. The services of a flow inside `<wl-flow-provider>` are made by the provider, so they do not
+ * see what a component or a directive on the element of the flow provides. Runs in the injection context of that
+ * element.
+ */
+export function reportIgnoredExtensions({ injector }: FlowScope): void {
+  for (const token of Object.values(tokens)) {
+    if (!(token instanceof InjectionToken) || reached.has(token)) continue;
+    const own: unknown = inject<unknown>(token, { optional: true });
+    if (own === null || own === inject<unknown>(token, { optional: true, skipSelf: true })) continue;
+    const name = String(token).replace('InjectionToken wireloom ', '');
+    injector
+      .get(FlowDiagnostics)
+      .report(
+        'ignored-extension',
+        `A directive or component on the element of the flow provides ${name}, and the flow does not see it, because <wl-flow-provider> around it made the services. Put the directive or the provider on <wl-flow-provider>.`,
+      );
+  }
+}
diff --git a/packages/primitives/src/lib/scope/provide-flow-scope.ts b/packages/primitives/src/lib/scope/provide-flow-scope.ts
index 7982bb9..55a824e 100644
--- a/packages/primitives/src/lib/scope/provide-flow-scope.ts
+++ b/packages/primitives/src/lib/scope/provide-flow-scope.ts
@@ -2,6 +2,9 @@ import { DestroyRef, ElementRef, Injector, inject, type Provider, type ProviderT
 import { EDGE_CONTEXT, FLOW_ID, FLOW_INSTANCE, NODE_CONTEXT, NODE_ID } from '../tokens';
 import { flowContracts } from './flow-runtime';
 import { FlowScope } from './flow-scope';
+import { reportIgnoredExtensions } from './ignored-extensions';
+
+declare const ngDevMode: unknown;
 
 function createScope(): FlowScope {
   const scope = new FlowScope(inject(Injector));
@@ -16,6 +19,7 @@ function adoptScope(): FlowScope {
   const element = inject(ElementRef);
   const outer = inject(FlowScope, { skipSelf: true, optional: true });
   if (outer?.claim(element)) {
+    if (ngDevMode) reportIgnoredExtensions(outer);
     inject(DestroyRef).onDestroy(() => {
       outer.release();
     });
```


## Alternatives considered
- **Making it work.** The provider makes its services before the element of the flow exists, and a toolbar beside the flow may have used them by then. The services read their extensions once, when they are made. Every reader would have to read them again when a flow arrives: 15 places, and a command that a toolbar saw as missing would appear later. Not small.
- **Only the rule in the guide**: it is there, and nobody reads it before losing the hour.

## Meanwhile
The plugin guide has the rule: a plugin names `wl-flow-provider` in its selector beside `wire-loom` and `[wlFlow]`, and its user puts it on the outermost of the two.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/scope/ignored-extensions.ts`.
