# Public API design

What using the library looks like, and the rules that map the xyflow API onto Angular. The complete, row-by-row mapping is generated in [plan/PARITY.md](../../plan/PARITY.md); this document explains the rules behind it.

This is the design that WP-001 freezes. Until then it can change through the wave 0 spikes; after that only through an interface change request. Names use the working prefix `af` (decision D1).

## A flow in thirty lines

```ts
import { Component, signal } from '@angular/core';
import { AngularFlow, type Connection, type Edge, type Node } from '@angular-flow/core';
import { Background } from '@angular-flow/core/background';
import { Controls } from '@angular-flow/core/controls';
import { MiniMap } from '@angular-flow/core/minimap';

@Component({
  selector: 'app-editor',
  imports: [AngularFlow, Background, Controls, MiniMap],
  template: `
    <angular-flow [(nodes)]="nodes" [(edges)]="edges" fitView (connect)="log($event)">
      <af-background variant="dots" />
      <af-controls />
      <af-minimap pannable zoomable />
    </angular-flow>
  `,
})
export class Editor {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: 'b', position: { x: 220, y: 80 }, data: { label: 'World' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);

  protected log(connection: Connection): void {
    console.log('connected', connection);
  }
}
```

With `[(nodes)]` and `[(edges)]` the flow writes changes back, and a new connection becomes an edge without any handler. Styles are imported once: `@angular-flow/core/styles/style.css`.

## Mapping rules

| xyflow | Angular | Example |
|---|---|---|
| Config prop `foo` | Input `[foo]`, same name | `[snapToGrid]="true"`, `[minZoom]="0.2"` |
| Callback prop `onFooBar(event, node)` | Output `(fooBar)` with **one object payload** | `(nodeClick)="open($event.node)"` |
| Callback that returns a value | **Function input** | `[isValidConnection]="canConnect"`, `[beforeDelete]="confirm"` |
| `nodes`, `edges`, `viewport` | `model()`: two-way capable | `[(nodes)]="nodes"` |
| `onNodesChange` / `onEdgesChange` | `(nodeChanges)` / `(edgeChanges)`, emitting a mutable changeset before it is applied | `(nodeChanges)="audit($event)"` |
| `className` props | `…Class` | `[noDragClass]="'nodrag'"` |
| Component `<Foo>` | `<af-foo>` | `<af-handle>`, `<af-panel>` |
| Hook `useFoo()` | `injectFoo()` | `injectFlow()`, `injectNodesData()` |
| Render prop / slot / component prop | `<ng-template afFoo>` or a component class | `<ng-template afNodeType="task" let-node>` |
| `ReactFlowProvider` | `<af-flow-provider>` | share one flow with sibling components |

Three deliberate deviations, each for an Angular reason:

- **`(flowError)` instead of `onError`**: an output named `error` would be confused with the native DOM event. No output of the library shadows a native event name.
- **Single-object payloads**: outputs carry one value, so `(nodeDragStop)` emits `{ event, node, nodes }` rather than three arguments (this is also what Svelte Flow does).
- **`(nodeChanges)` is not `(nodesChange)`**: the latter is the model's own output and carries the new array; the former carries the changeset. Both exist.

## State modes

```html
<!-- 1. Two-way: the usual choice. The flow applies changes and writes the array back. -->
<angular-flow [(nodes)]="nodes" [(edges)]="edges" />

<!-- 2. One-way: the flow owns its copy; a new array from the parent replaces it. -->
<angular-flow [nodes]="nodesFromServer()" [edges]="edgesFromServer()" />

<!-- 3. Uncontrolled: an initial value, never re-seeded. -->
<angular-flow [defaultNodes]="initialNodes" [defaultEdges]="initialEdges" />

<!-- 4. Controlled: the flow never changes state. You apply every changeset. -->
<angular-flow
  controlled
  [nodes]="store.nodes()"
  [edges]="store.edges()"
  (nodeChanges)="store.applyNodeChanges($event)"
  (edgeChanges)="store.applyEdgeChanges($event)"
  (connect)="store.addEdge($event)" />
```

In every mode `(nodeChanges)` fires first with a mutable `NodeChangeset`, so an application can filter or rewrite changes even in two-way mode. Mode 4 is what state libraries (NgRx SignalStore, a plain signal service) use; `changeset.applyTo(nodes)` does the work.

## Custom nodes

```ts
type TaskNode = Node<{ title: string; done: boolean }, 'task'>;

@Component({
  selector: 'app-task-node',
  imports: [Handle],
  template: `
    <af-handle type="target" position="left" />
    <label>
      <input type="checkbox" afNoDrag [checked]="data().done" (change)="toggle()" />
      {{ data().title }}
    </label>
    <af-handle type="source" position="right" />
  `,
})
export class TaskNodeView {
  // Declared inputs are bound automatically; undeclared node props are simply not passed.
  readonly id = input.required<string>();
  readonly data = input.required<TaskNode['data']>();
  readonly selected = input(false);

  private readonly flow = injectFlow<TaskNode>();

  protected toggle(): void {
    this.flow.updateNodeData(this.id(), { done: !this.data().done });
  }
}
```

```html
<angular-flow [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="{ task: TaskNodeView }" />
```

Or inline, without a component:

```html
<angular-flow [(nodes)]="nodes" [(edges)]="edges">
  <ng-template afNodeType="task" let-node>
    <af-handle type="target" position="left" />
    {{ node.data.title }}
    <af-handle type="source" position="right" />
  </ng-template>
</angular-flow>
```

Inside a node, `injectNodeContext()` returns the same props as signals (`id`, `data`, `selected`, `dragging`, `isConnectable`, `positionAbsoluteX`, ...), so deeply nested children do not need inputs passed down.

## Custom edges

Edges render inside SVG, which adds two rules: the component selector is a `g` element, and root elements of the template carry the `svg:` prefix.

```ts
@Component({
  selector: 'g[appButtonEdge]',
  imports: [BaseEdge, EdgeLabel],
  template: `
    <svg:g afBaseEdge [path]="path().path" [markerEnd]="edge.markerEnd()" />
    <af-edge-label [x]="path().labelX" [y]="path().labelY">
      <button afNoDrag afNoPan (click)="remove()">x</button>
    </af-edge-label>
  `,
})
export class ButtonEdge {
  protected readonly edge = injectEdgeContext();
  private readonly flow = injectFlow();

  protected readonly path = computed(() => {
    const [path, labelX, labelY] = getBezierPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    });
    return { path, labelX, labelY };
  });

  protected remove(): void {
    void this.flow.deleteElements({ edges: [{ id: this.edge.id() }] });
  }
}
```

The label is HTML, declared inside the SVG edge and rendered in the label layer through the portal registry. In dev mode the library reports an edge whose elements ended up in the wrong namespace and names the fix.

## The composition API

"Composition API" means two things here, and both are supported.

### 1. Inject functions (the hooks)

Every xyflow hook has an `inject…()` counterpart that returns signals. They work anywhere Angular allows `inject()`: components, directives, host directives, services provided in the flow, custom nodes and edges, panels, portals, and siblings under `<af-flow-provider>`.

| Function | Returns |
|---|---|
| `injectFlow<N, E>()` | The flow instance: `getNodes`, `setNodes`, `updateNodeData`, `deleteElements`, `fitView`, `screenToFlowPosition`, `toObject`, ... |
| `injectNodes()`, `injectNode(id)`, `injectInternalNode(id)` | `Signal<Node[]>`, `Signal<Node \| undefined>`, ... |
| `injectEdges()`, `injectEdge(id)` | Same for edges |
| `injectNodesData(ids)`, `injectEdgesData(ids)` | Only the `data` of the given elements; does not notify on moves or selection |
| `injectNodeConnections({ handleType, handleId, onConnect, onDisconnect })` | Connections of a node or handle |
| `injectViewport()`, `injectOnViewportChange(handlers)` | The viewport signal; lifecycle callbacks |
| `injectConnection()` | The connection being dragged |
| `injectNodeId()`, `injectNodeContext()`, `injectEdgeContext()` | Context of the node or edge the caller renders in |
| `injectKeyPress(keyCode)` | `Signal<boolean>` |
| `injectOnSelectionChange(handler)`, `injectFlowEvent(name, handler)` | Subscriptions with automatic cleanup |
| `injectNodesInitialized()`, `injectViewportInitialized()` | `Signal<boolean>` |
| `injectUpdateNodeInternals()` | Re-measure nodes after changing handles |
| `injectFlowStore()` | The six sub-stores, for advanced use |

Ids may be plain values or signals. Selector-style hooks (`useNodesStore(selector)`) are just `computed(() => ...)`; `shallowEqual` is exported for equality.

```ts
@Component({
  selector: 'app-selection-summary',
  template: `{{ count() }} selected`,
})
export class SelectionSummary {
  private readonly nodes = injectNodes();
  protected readonly count = computed(() => this.nodes().filter((node) => node.selected).length);
}
```

### 2. Directive composition

Every behaviour of the library is a standalone directive, usable in a template or through Angular's `hostDirectives`:

```ts
@Component({
  selector: 'app-toolbar-button',
  hostDirectives: [NoDrag, NoPan],   // the same directives as afNoDrag / afNoPan
  template: `<ng-content />`,
})
export class ToolbarButton {}
```

Flow-level features are directives on the flow element. They inject the flow and need no change to the library:

```ts
@Directive({ selector: 'angular-flow[appAutosave]' })
export class Autosave {
  constructor() {
    const flow = injectFlow();
    injectFlowEvent('nodeDragStop', () => localStorage.setItem('flow', JSON.stringify(flow.toObject())));
  }
}
```

Plugins that must run for every node or edge register a function with `provideNodeBehavior()` or `provideEdgeBehavior()`; it runs in that element's injection context, where `injectNodeContext()` works. The extension packages of wave 6 are built with exactly these tools.

## Typing

`Node<Data, Type>` and `Edge<Data, Type>` are the upstream types. A union of node types flows through inputs, templates and inject functions:

```ts
type AppNode = TaskNode | NoteNode;
const flow = injectFlow<AppNode>();
flow.getNode('1'); // AppNode | undefined, narrowed by `type`
```

Template contexts are typed with `ngTemplateContextGuard`, so `let-node` in `<ng-template afNodeType="task">` is a `TaskNode` when the flow's node type is known. Type tests are part of WP-001 and WP-170.

## Server rendering

No extra API is required. To get a complete first paint, give the flow what it cannot measure on the server:

```html
<angular-flow [nodes]="nodes" [edges]="edges" fitView [width]="1200" [height]="700" />
```

with `width`/`height` (or `initialWidth`/`initialHeight`) on the nodes, and `handles` on nodes whose edges should be in the server HTML. Without them the flow still renders and hydrates correctly; it just completes after measuring in the browser.

## Application-wide defaults

```ts
bootstrapApplication(App, {
  providers: [provideAngularFlowDefaults({ minZoom: 0.2, snapToGrid: true, proOptions: { hideAttribution: false } })],
});
```

## Stability

Public API is recorded in one API golden file per entry point; a change to a golden is a reviewed event. Experimental APIs (the change middlewares, as upstream) are marked `@experimental` in TSDoc and may change in minor versions.
