# WP-303: every name and role description from the message table

Status: done
Requested by: agent-303 on 2026-12-24
Blocks: US-303-04, both criteria (gaps G4 to G7)

## Need

- A node is a focusable `group` without an accessible name unless the application sets `ariaLabel` (WCAG 4.1.2).
- The flow has the role `application`, which requires a name, and has none.
- The box around the selected nodes takes the focus and has neither a role nor a name.
- "Edge from a to b", "xyflow attribution" and the role descriptions "node" and "edge" are English whatever
  `withMessages()` holds.

Upstream has all of this. The fix keeps its English texts as the defaults.

## Smallest change that would work

New keys in the message table of the kernel (an API golden change), used by the kit:

```diff
diff --git a/packages/core/src/lib/attribution/attribution.ts b/packages/core/src/lib/attribution/attribution.ts
index b0cac8f..811aa0f 100644
--- a/packages/core/src/lib/attribution/attribution.ts
+++ b/packages/core/src/lib/attribution/attribution.ts
@@ -1,5 +1,5 @@
 import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
-import { FlowOptions } from '@wireloom/primitives';
+import { FlowAnnouncer, FlowOptions } from '@wireloom/primitives';
 import { registerPanel, sidesOf } from '../panel/panel-part';
 
 /**
@@ -15,13 +15,14 @@ import { registerPanel, sidesOf } from '../panel/panel-part';
     href="https://github.com/xyflow/xyflow"
     target="_blank"
     rel="noopener noreferrer"
-    aria-label="xyflow attribution"
+    [attr.aria-label]="messages()['attribution.ariaLabel']"
     >xyflow</a
   >`,
   encapsulation: ViewEncapsulation.None,
   host: { class: 'angular-flow__attribution angular-flow__panel', '[class]': 'sides()' },
 })
 export class Attribution {
+  protected readonly messages = inject(FlowAnnouncer).messages;
   private readonly position = inject(FlowOptions).get('attributionPosition');
 
   /** The class of each side the element touches. */
diff --git a/packages/core/src/lib/edges/edge-wrapper.ts b/packages/core/src/lib/edges/edge-wrapper.ts
index 49de356..0afe9c6 100644
--- a/packages/core/src/lib/edges/edge-wrapper.ts
+++ b/packages/core/src/lib/edges/edge-wrapper.ts
@@ -15,6 +15,7 @@ import {
   ENTITY_ORIGIN,
   EdgesState,
   FLOW_ID,
+  FlowAnnouncer,
   FlowDiagnostics,
   FlowOptions,
   WlEdge,
@@ -51,6 +52,7 @@ export class EdgeWrapper {
   private readonly looks = inject(EdgeLooks);
   private readonly flowId = inject(FLOW_ID);
   private readonly options = inject(FlowOptions);
+  private readonly messages = inject(FlowAnnouncer).messages;
   private readonly elementsSelectable = this.options.get('elementsSelectable');
   private readonly edgesFocusable = this.options.get('edgesFocusable');
   private readonly noPanClass = this.options.get('noPanClass');
@@ -114,11 +116,12 @@ export class EdgeWrapper {
     return {
       tabindex: focusable ? 0 : null,
       role: ariaRole ?? (focusable ? 'group' : 'img'),
-      'aria-roledescription': 'edge',
+      'aria-roledescription': this.messages()['edge.ariaRoleDescription'],
       'data-id': id,
       'data-testid': `wl__edge-${id}`,
       // An empty label is none, and `null`, which data written for React Flow has, leaves the attribute out.
-      'aria-label': ariaLabel === undefined || ariaLabel === '' ? `Edge from ${source} to ${target}` : ariaLabel,
+      'aria-label':
+        ariaLabel === undefined || ariaLabel === '' ? this.messages()['edge.ariaLabel']({ source, target }) : ariaLabel,
       'aria-describedby': focusable ? `angular-flow__edge-desc-${this.flowId()}` : null,
       ...domAttributes,
     };
diff --git a/packages/core/src/lib/flow/wireloom.ts b/packages/core/src/lib/flow/wireloom.ts
index 396aae6..eee2e7a 100644
--- a/packages/core/src/lib/flow/wireloom.ts
+++ b/packages/core/src/lib/flow/wireloom.ts
@@ -11,6 +11,7 @@ import {
 import type { ColorMode, Edge, EdgeMarkerType, Node, PanelPosition, StyleDeclarations } from '@wireloom/kernel';
 import {
   EdgesState,
+  FlowAnnouncer,
   FlowOptions,
   NodesState,
   SelectionState,
@@ -201,6 +202,7 @@ import { FlowViewport } from '../viewport/flow-viewport';
     class: 'angular-flow',
     '[class]': 'colorMode()',
     role: 'application',
+    '[attr.aria-label]': "messages()['flow.ariaLabel']",
     'data-testid': 'wl__wrapper',
   },
 })
@@ -302,6 +304,8 @@ export class Wireloom<N extends Node = Node, E extends Edge = Edge> implements O
 
   private readonly selection = inject(SelectionState);
 
+  /** The texts of the flow. */
+  protected readonly messages = inject(FlowAnnouncer).messages;
   /** The class of the colour mode. */
   protected readonly colorMode = injectColorModeClass();
   /** Whether the user is making a connection. */
diff --git a/packages/core/src/lib/nodes/node-wrapper.ts b/packages/core/src/lib/nodes/node-wrapper.ts
index 9d49306..c95b262 100644
--- a/packages/core/src/lib/nodes/node-wrapper.ts
+++ b/packages/core/src/lib/nodes/node-wrapper.ts
@@ -3,6 +3,7 @@ import { errorMessages } from '@wireloom/kernel';
 import {
   ENTITY_ORIGIN,
   FLOW_ID,
+  FlowAnnouncer,
   FlowDiagnostics,
   FlowOptions,
   NODE_CONTEXT,
@@ -58,6 +59,7 @@ export class NodeWrapper {
   private readonly nodes = inject(NodesState);
   private readonly options = inject(FlowOptions);
   private readonly flowId = inject(FLOW_ID);
+  private readonly messages = inject(FlowAnnouncer).messages;
 
   protected readonly node = inject(NODE_CONTEXT);
 
@@ -80,16 +82,19 @@ export class NodeWrapper {
       const node = this.nodes.node(id);
       const isFocusable = node?.focusable ?? this.options.get('nodesFocusable')();
       const role = node?.ariaRole ?? (isFocusable ? 'group' : undefined);
+      const label = node?.data['label'];
+      const name = typeof label === 'string' && label !== '' ? label : this.messages()['node.ariaLabel']({ id });
       return {
         'data-id': id,
         'data-testid': `wl__node-${id}`,
         ...(isFocusable && { tabindex: '0' }),
         ...(role !== undefined && { role }),
-        'aria-roledescription': 'node',
+        'aria-roledescription': this.messages()['node.ariaRoleDescription'],
         ...(!this.options.get('disableKeyboardA11y')() && {
           'aria-describedby': `angular-flow__node-desc-${this.flowId()}`,
         }),
-        ...(node?.ariaLabel !== undefined && { 'aria-label': node.ariaLabel }),
+        // An element without a role may not have a name.
+        ...((node?.ariaLabel !== undefined || role !== undefined) && { 'aria-label': node?.ariaLabel ?? name }),
         ...toAttributes(node?.domAttributes),
       };
     },
diff --git a/packages/core/src/lib/selection/nodes-selection.ts b/packages/core/src/lib/selection/nodes-selection.ts
index 1145688..0a40d18 100644
--- a/packages/core/src/lib/selection/nodes-selection.ts
+++ b/packages/core/src/lib/selection/nodes-selection.ts
@@ -1,15 +1,22 @@
 import { Component, ViewEncapsulation, inject } from '@angular/core';
-import { FlowOptions, WlNodesSelection } from '@wireloom/primitives';
+import { FlowAnnouncer, FlowOptions, WlNodesSelection } from '@wireloom/primitives';
 
 /** The box around the selected nodes, with the classes of upstream. The shell renders it while it is active. */
 @Component({
   selector: 'div[wlKitNodesSelection]',
   imports: [WlNodesSelection],
-  template: '<div wlNodesSelection class="angular-flow__nodesselection-rect"></div>',
+  template: `<div
+    wlNodesSelection
+    role="group"
+    [attr.aria-label]="messages()['selection.ariaLabel']"
+    class="angular-flow__nodesselection-rect"
+  ></div>`,
   encapsulation: ViewEncapsulation.None,
   host: { class: 'angular-flow__nodesselection angular-flow__container', '[class]': 'noPanClass()' },
 })
 export class NodesSelection {
+  /** The texts of the flow. */
+  protected readonly messages = inject(FlowAnnouncer).messages;
   /** The class of an area that does not move the viewport. */
   protected readonly noPanClass = inject(FlowOptions).get('noPanClass');
 }
diff --git a/packages/kernel/src/lib/model/aria.ts b/packages/kernel/src/lib/model/aria.ts
index c2d554f..deb6c85 100644
--- a/packages/kernel/src/lib/model/aria.ts
+++ b/packages/kernel/src/lib/model/aria.ts
@@ -16,6 +16,14 @@ export const defaultAriaLabelConfig = {
   'controls.interactive.ariaLabel': 'Toggle Interactivity',
   'minimap.ariaLabel': 'Mini Map',
   'handle.ariaLabel': 'Handle',
+  'flow.ariaLabel': 'Flow',
+  'selection.ariaLabel': 'Selected nodes',
+  'attribution.ariaLabel': 'xyflow attribution',
+  'node.ariaLabel': ({ id }: { id: string }): string => `Node ${id}`,
+  'node.ariaRoleDescription': 'node',
+  'edge.ariaLabel': ({ source, target }: { source: string; target: string }): string =>
+    `Edge from ${source} to ${target}`,
+  'edge.ariaRoleDescription': 'edge',
 };
 
 /** The texts an application may replace. */
```

`e2e/a11y/fixture/src/translated.ts` has to get the new keys in the same commit; it does not compile without them,
which is what makes a forgotten key fail.

The default name of an added `<wl-control-button>` is the title of its command (G8) and is not part of this.

## Alternatives considered

- Name a node only from `ariaLabel`, as upstream: the node stays without a name.
- `aria-labelledby` pointing at the content of the node: a custom node would read its whole content as its name.

## Meanwhile

`e2e/a11y/known-findings.ts` (`NAMELESS`, `NAMELESS_SELECTION`, `NOT_TRANSLATED`) lists them. Tried here with the
diff applied and then reverted: `names.spec.ts` fails for "gone" on every entry except the title of the added button,
and nothing new appears but the labels of the nodes of the fixture, which the spec already counts as the page's.
The component tests of the kit were not run against it.

## Outcome

Accepted 2026-12-24. It is applied after the branch `perf/react-level`, which works in the same files, by WP-313 at the latest.

Done with WP-313.
