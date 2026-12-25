# WP-170: every inject function fails outside a flow with error 001

Status: done
Requested by: agent-170 on 2026-12-24
Blocks: US-170-04, "called outside a flow, each function fails with the same clear error"

## Need

`injectFlow()` and `injectFlowRuntime()` throw the message of error 001 outside a flow. The other functions call `inject(SomeContract)`, so the caller reads Angular's NG0201 about `NodesState` or `FlowEvents`, a name that says nothing to an application developer. They are in the directories of other work packages.

Not included: `injectKeyPress()` works without a flow on purpose, and `injectNodeId()`, `injectNodeContext()` and `injectEdgeContext()` need a node or an edge and say so.

## Smallest change that would work

One helper, `utils/inject-in-flow.ts`, used in place of `inject()` for the service of the flow. Tried on this branch and reverted: type check, lint and all 1290 primitives and 245 core tests pass. Together with `WP-170-provide-flow` it adds 49 bytes to `primitives`.

```diff
diff --git a/packages/primitives/src/lib/connection/inject-connection.ts b/packages/primitives/src/lib/connection/inject-connection.ts
index a9e9283..63d9b67 100644
--- a/packages/primitives/src/lib/connection/inject-connection.ts
+++ b/packages/primitives/src/lib/connection/inject-connection.ts
@@ -1,2 +1,2 @@
-import { computed, inject, type Signal } from '@angular/core';
+import { computed, type Signal } from '@angular/core';
 import type { ConnectionState as ConnectionValue, Node } from '@wireloom/kernel';
@@ -4,2 +4,3 @@ import { ConnectionState } from '../contracts';
 import { shallowEqual } from '../utils/shallow-equal';
+import { injectInFlow } from '../utils/inject-in-flow';
 
@@ -23,3 +24,3 @@ export function injectConnection<Selected, NodeType extends Node = Node>(
 export function injectConnection(selector?: (connection: ConnectionValue<Node>) => unknown): Signal<unknown> {
-  const connection = inject(ConnectionState).connection as Signal<ConnectionValue<Node>>;
+  const connection = injectInFlow(ConnectionState).connection as Signal<ConnectionValue<Node>>;
   return selector ? computed(() => selector(connection()), { equal: shallowEqual }) : connection;
diff --git a/packages/primitives/src/lib/input/inject-interaction.ts b/packages/primitives/src/lib/input/inject-interaction.ts
index ca48e0f..17e9f8b 100644
--- a/packages/primitives/src/lib/input/inject-interaction.ts
+++ b/packages/primitives/src/lib/input/inject-interaction.ts
@@ -1,3 +1,3 @@
-import { inject } from '@angular/core';
 import { InteractionState } from '../contracts';
+import { injectInFlow } from '../utils/inject-in-flow';
 
@@ -5,3 +5,3 @@ import { InteractionState } from '../contracts';
 export function injectInteraction(): InteractionState {
-  return inject(InteractionState);
+  return injectInFlow(InteractionState);
 }
diff --git a/packages/primitives/src/lib/measure/inject-update-node-internals.ts b/packages/primitives/src/lib/measure/inject-update-node-internals.ts
index b489964..e76dfaf 100644
--- a/packages/primitives/src/lib/measure/inject-update-node-internals.ts
+++ b/packages/primitives/src/lib/measure/inject-update-node-internals.ts
@@ -1,3 +1,3 @@
-import { inject } from '@angular/core';
 import { FlowMeasurer } from '../contracts';
+import { injectInFlow } from '../utils/inject-in-flow';
 
@@ -10,3 +10,3 @@ import { FlowMeasurer } from '../contracts';
 export function injectUpdateNodeInternals(): (id: string | readonly string[]) => void {
-  const measurer = inject(FlowMeasurer);
+  const measurer = injectInFlow(FlowMeasurer);
   return (id) => {
diff --git a/packages/primitives/src/lib/scope/flow-runtime.ts b/packages/primitives/src/lib/scope/flow-runtime.ts
index 7b3614a..4e03b13 100644
--- a/packages/primitives/src/lib/scope/flow-runtime.ts
+++ b/packages/primitives/src/lib/scope/flow-runtime.ts
@@ -1,3 +1,2 @@
-import { inject, type ProviderToken } from '@angular/core';
-import { errorMessages } from '@wireloom/kernel';
+import type { ProviderToken } from '@angular/core';
 import {
@@ -30,2 +29,3 @@ import {
 } from '../contracts';
+import { injectInFlow } from '../utils/inject-in-flow';
 import { FlowScope } from './flow-scope';
@@ -125,4 +125,3 @@ export interface FlowRuntime {
 export function injectFlowRuntime(): FlowRuntime {
-  const scope = inject(FlowScope, { optional: true });
-  if (!scope) throw new Error(errorMessages.error001());
+  const scope = injectInFlow(FlowScope);
   const runtime = {};
diff --git a/packages/primitives/src/lib/selection/inject-on-selection-change.ts b/packages/primitives/src/lib/selection/inject-on-selection-change.ts
index 95fddb6..1e1d381 100644
--- a/packages/primitives/src/lib/selection/inject-on-selection-change.ts
+++ b/packages/primitives/src/lib/selection/inject-on-selection-change.ts
@@ -4,2 +4,3 @@ import { FlowEvents } from '../contracts';
 import type { FlowEventHandler, FlowSelection } from '../types';
+import { injectInFlow } from '../utils/inject-in-flow';
 
@@ -13,3 +14,3 @@ export function injectOnSelectionChange<NodeType extends Node = Node, EdgeType e
 ): void {
-  const end = inject(FlowEvents).on('selectionChange', handler as unknown as FlowEventHandler<FlowSelection>);
+  const end = injectInFlow(FlowEvents).on('selectionChange', handler as unknown as FlowEventHandler<FlowSelection>);
   inject(DestroyRef).onDestroy(end);
diff --git a/packages/primitives/src/lib/state/commands/inject-flow-commands.ts b/packages/primitives/src/lib/state/commands/inject-flow-commands.ts
index 49f2587..bc7d088 100644
--- a/packages/primitives/src/lib/state/commands/inject-flow-commands.ts
+++ b/packages/primitives/src/lib/state/commands/inject-flow-commands.ts
@@ -1,4 +1,4 @@
-import { inject } from '@angular/core';
 import { FlowCommands } from '../../contracts';
 import type { FlowCommandRunner } from '../../types';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -14,3 +14,3 @@ import type { FlowCommandRunner } from '../../types';
 export function injectFlowCommands(): FlowCommandRunner {
-  return inject(FlowCommands);
+  return injectInFlow(FlowCommands);
 }
diff --git a/packages/primitives/src/lib/state/edges/inject-edges.ts b/packages/primitives/src/lib/state/edges/inject-edges.ts
index 7ce645a..4992b3f 100644
--- a/packages/primitives/src/lib/state/edges/inject-edges.ts
+++ b/packages/primitives/src/lib/state/edges/inject-edges.ts
@@ -14,2 +14,3 @@ import { shallowEqual } from '../../utils/shallow-equal';
 import { sameItems } from './same';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -36,3 +37,3 @@ export interface NodeConnectionsOptions {
 export function injectEdges<EdgeType extends Edge = Edge>(): Signal<EdgeType[]> {
-  const edges = inject(EdgesState);
+  const edges = injectInFlow(EdgesState);
   return computed(() => [...edges.list()] as EdgeType[]);
@@ -46,3 +47,3 @@ export function injectEdges<EdgeType extends Edge = Edge>(): Signal<EdgeType[]>
 export function injectEdge<EdgeType extends Edge = Edge>(id: MaybeSignal<string>): Signal<EdgeType | undefined> {
-  const edges = inject(EdgesState);
+  const edges = injectInFlow(EdgesState);
   return computed(() => edges.edge(readMaybeSignal(id)) as EdgeType | undefined);
@@ -68,3 +69,3 @@ export function injectEdgesData<EdgeType extends Edge = Edge>(
 export function injectEdgesData(ids: MaybeSignal<string | readonly string[]>): Signal<unknown> {
-  const edges = inject(EdgesState);
+  const edges = injectInFlow(EdgesState);
   const view = (id: string): EdgeDataView | undefined => {
@@ -104,3 +105,3 @@ export function injectNodeConnections(options: NodeConnectionsOptions = {}): Sig
   const { handleType, handleId, onConnect, onDisconnect } = options;
-  const edges = inject(EdgesState);
+  const edges = injectInFlow(EdgesState);
   const nodeId = options.id ?? inject(NODE_ID, { optional: true });
diff --git a/packages/primitives/src/lib/state/events/inject-flow-event.ts b/packages/primitives/src/lib/state/events/inject-flow-event.ts
index f8454bf..e109ef9 100644
--- a/packages/primitives/src/lib/state/events/inject-flow-event.ts
+++ b/packages/primitives/src/lib/state/events/inject-flow-event.ts
@@ -4,2 +4,3 @@ import { FlowEvents } from '../../contracts';
 import type { FlowEventHandler, FlowEventMap, FlowEventName } from '../../types';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -45,3 +46,3 @@ export function injectFlowEvent<Name extends FlowEventName, NodeType extends Nod
 ): void {
-  const end = inject(FlowEvents).on(name, handler as FlowEventHandler<unknown>);
+  const end = injectInFlow(FlowEvents).on(name, handler as FlowEventHandler<unknown>);
   inject(DestroyRef).onDestroy(end);
diff --git a/packages/primitives/src/lib/state/nodes/inject-nodes.ts b/packages/primitives/src/lib/state/nodes/inject-nodes.ts
index f5f79b2..d6a6390 100644
--- a/packages/primitives/src/lib/state/nodes/inject-nodes.ts
+++ b/packages/primitives/src/lib/state/nodes/inject-nodes.ts
@@ -1,2 +1,2 @@
-import { computed, inject, type Signal } from '@angular/core';
+import { computed, type Signal } from '@angular/core';
 import { nodeHasDimensions, type InternalNode, type Node } from '@wireloom/kernel';
@@ -6,2 +6,3 @@ import { readMaybeSignal } from '../../utils/coerce';
 import { shallowEqual } from '../../utils/shallow-equal';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -23,3 +24,3 @@ export interface NodesInitializedOptions {
 export function injectNodes<NodeType extends Node = Node>(): Signal<NodeType[]> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   return computed(() => nodes.list() as NodeType[]);
@@ -33,3 +34,3 @@ export function injectNodes<NodeType extends Node = Node>(): Signal<NodeType[]>
 export function injectNode<NodeType extends Node = Node>(id: MaybeSignal<string>): Signal<NodeType | undefined> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   return computed(() => nodes.node(readMaybeSignal(id)) as NodeType | undefined);
@@ -45,3 +46,3 @@ export function injectInternalNode<NodeType extends Node = Node>(
 ): Signal<InternalNode<NodeType> | undefined> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   return computed(() => nodes.internalNode(readMaybeSignal(id)) as InternalNode<NodeType> | undefined);
@@ -51,3 +52,3 @@ export function injectInternalNode<NodeType extends Node = Node>(
 export function injectInternalNodes<NodeType extends Node = Node>(): Signal<InternalNode<NodeType>[]> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   return computed(() =>
@@ -76,3 +77,3 @@ export function injectNodesData<NodeType extends Node = Node>(
 export function injectNodesData(ids: MaybeSignal<string | readonly string[] | null | undefined>): Signal<unknown> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   const viewOf = (id: string): Signal<NodeDataView | null> =>
@@ -106,3 +107,3 @@ export function injectNodesData(ids: MaybeSignal<string | readonly string[] | nu
 export function injectNodesInitialized(options: NodesInitializedOptions = {}): Signal<boolean> {
-  const nodes = inject(NodesState);
+  const nodes = injectInFlow(NodesState);
   if (!options.includeHiddenNodes) return nodes.nodesInitialized;
diff --git a/packages/primitives/src/lib/state/transactions/inject-change-interceptor.ts b/packages/primitives/src/lib/state/transactions/inject-change-interceptor.ts
index 4d648c0..bf0c992 100644
--- a/packages/primitives/src/lib/state/transactions/inject-change-interceptor.ts
+++ b/packages/primitives/src/lib/state/transactions/inject-change-interceptor.ts
@@ -4,2 +4,3 @@ import { FlowTransactions } from '../../contracts';
 import type { ChangeInterceptor } from '../../types';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -19,3 +20,3 @@ export function injectChangeInterceptor<NodeType extends Node = Node, EdgeType e
 ): void {
-  const end = inject(FlowTransactions).intercept(interceptor as unknown as ChangeInterceptor);
+  const end = injectInFlow(FlowTransactions).intercept(interceptor as unknown as ChangeInterceptor);
   inject(DestroyRef).onDestroy(end);
diff --git a/packages/primitives/src/lib/state/viewport/inject-viewport.ts b/packages/primitives/src/lib/state/viewport/inject-viewport.ts
index 1f65bb7..3cf61f1 100644
--- a/packages/primitives/src/lib/state/viewport/inject-viewport.ts
+++ b/packages/primitives/src/lib/state/viewport/inject-viewport.ts
@@ -3,2 +3,3 @@ import type { Viewport } from '@wireloom/kernel';
 import { FlowEvents, ViewportState } from '../../contracts';
+import { injectInFlow } from '../../utils/inject-in-flow';
 
@@ -16,3 +17,3 @@ export interface ViewportChangeHandlers {
 export function injectViewport(): Signal<Viewport> {
-  return inject(ViewportState).viewport;
+  return injectInFlow(ViewportState).viewport;
 }
@@ -21,3 +22,3 @@ export function injectViewport(): Signal<Viewport> {
 export function injectViewportInitialized(): Signal<boolean> {
-  return inject(ViewportState).initialized;
+  return injectInFlow(ViewportState).initialized;
 }
@@ -30,3 +31,3 @@ export function injectViewportInitialized(): Signal<boolean> {
 export function injectOnViewportChange(handlers: ViewportChangeHandlers): void {
-  const events = inject(FlowEvents);
+  const events = injectInFlow(FlowEvents);
   const destroyRef = inject(DestroyRef);
diff --git a/packages/primitives/src/lib/tools/inject-flow-tools.ts b/packages/primitives/src/lib/tools/inject-flow-tools.ts
index 7e8265c..29e2ea4 100644
--- a/packages/primitives/src/lib/tools/inject-flow-tools.ts
+++ b/packages/primitives/src/lib/tools/inject-flow-tools.ts
@@ -1,3 +1,3 @@
-import { inject } from '@angular/core';
 import { FlowTools } from '../contracts';
+import { injectInFlow } from '../utils/inject-in-flow';
 
@@ -5,3 +5,3 @@ import { FlowTools } from '../contracts';
 export function injectFlowTools(): FlowTools {
-  return inject(FlowTools);
+  return injectInFlow(FlowTools);
 }
diff --git a/packages/primitives/src/lib/utils/inject-in-flow.ts b/packages/primitives/src/lib/utils/inject-in-flow.ts
new file mode 100644
index 0000000..dfeddbf
--- /dev/null
+++ b/packages/primitives/src/lib/utils/inject-in-flow.ts
@@ -0,0 +1,13 @@
+import { inject, type ProviderToken } from '@angular/core';
+import { errorMessages } from '@wireloom/kernel';
+
+/**
+ * A service of the flow around the caller, for the inject functions of the library.
+ *
+ * @throws when there is no flow around the caller, with the message of error 001
+ */
+export function injectInFlow<T>(token: ProviderToken<T>): T {
+  const service = inject(token, { optional: true });
+  if (!service) throw new Error(errorMessages.error001());
+  return service;
+}
```

Then `api/inject-flow.ts` can use the helper too, and `api/conformance.spec.ts` › "needs a flow around the caller" becomes `.toThrow('wl-flow-provider')` (one line, tried).

## Alternatives considered

- Nothing: each function still fails, with a message that names an internal service.
- A default factory on every contract that throws: `inject(contract, { optional: true })` would throw as well.

## Meanwhile

The suite asserts that each function throws outside a flow, and the message for the two functions that have it.

## Outcome

Accepted 2026-12-24 as proposed. `injectFlow()` uses the helper too, and the conformance suite asserts the message for every function.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/utils/inject-in-flow.ts`.
