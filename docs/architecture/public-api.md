# Public API design

What using the library looks like, and the rules that map the xyflow API onto Angular. The complete, row-by-row mapping is generated in [plan/PARITY.md](../../plan/PARITY.md); this document explains the rules behind it. Names are defined in the [glossary](glossary.md).

This API is frozen by WP-001; it changes through an interface change request only. Names use the prefix `wl` (decision D1). Code in this document shows the shape; the exact signatures are in the API goldens (`api/*.api.md`).

There are three ways in, and they share one runtime:

1. **The kit** (`@wireloom/core`): `<wire-loom>` with arrays, as in React Flow. Start here.
2. **The primitives** (`@wireloom/primitives`): headless directives on your own markup. Use them when the diagram is your design, not ours.
3. **The providers**: `provideWireloom(...)` to change behaviour for an application, a route or one component, without touching a template.

## A flow in thirty lines

```ts
import { Component, signal } from '@angular/core';
import { Wireloom, type Connection, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

@Component({
  selector: 'app-editor',
  imports: [Wireloom, Background, Controls, MiniMap],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView (connect)="log($event)">
      <wl-background variant="dots" />
      <wl-controls />
      <wl-minimap pannable zoomable />
    </wire-loom>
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

With `[(nodes)]` and `[(edges)]` the flow writes changes back, and a new connection becomes an edge without any handler. Styles are imported once: `@wireloom/core/styles/style.css`. An application that also has a headless flow imports `@wireloom/primitives/styles/primitives.css` **before** the stylesheet of the kit: the elements of the kit have the headless classes too, and its rules have to win (a handle of the kit takes the pointer only when a connection may start there).

## Mapping rules

| xyflow | Angular | Example |
|---|---|---|
| Config prop `foo` | Input `[foo]`, same name | `[snapToGrid]="true"`, `[minZoom]="0.2"` |
| Callback prop `onFooBar(event, node)` | Output `(fooBar)` with **one object payload** | `(nodeClick)="open($event.node)"` |
| Callback that returns a value | **Function input**, also available as a guard provider | `[isValidConnection]="canConnect"`, `[beforeDelete]="confirm"` |
| `nodes`, `edges`, `viewport` | `model()`: two-way capable | `[(nodes)]="nodes"` |
| `onNodesChange` / `onEdgesChange` | `(nodeChanges)` / `(edgeChanges)`, emitting a changeset before it is applied | `(nodeChanges)="audit($event)"` |
| `className` props | `…Class` | `[noDragClass]="'nodrag'"` |
| Component `<Foo>` | `<wl-foo>` | `<wl-handle>`, `<wl-panel>` |
| Hook `useFoo()` | `injectFoo()` | `injectFlow()`, `injectNodesData()` |
| Render prop / slot / component prop | `<ng-template wlFoo>` or a component class | `<ng-template wlNodeType="task" let-node>` |
| `ReactFlowProvider` | `<wl-flow-provider>` | share one flow with sibling components |
| Key code props | The same inputs, implemented as bindings in the `Keymap` | `[deleteKeyCode]="['Backspace', 'Delete']"` |
| Utility functions | The same functions, exported from the kernel and re-exported by the kit | `getBezierPath`, `applyNodeChanges`, `addEdge` |

Data types (`Node`, `Edge`, `Connection`, `Viewport`, the change types) keep upstream's field names, so a document saved by React Flow type-checks and loads unchanged.

## Deviations from upstream

Deliberate differences. Each has a reason that comes from Angular or from the design, and each is tested. These are the ones an application meets first; [ADR-0033](../adr/0033-deviations-from-upstream.md) holds every one that has no decision of its own.

| Upstream | Here | Why |
|---|---|---|
| `onError` | `(flowError)` | An output named `error` would be confused with the native DOM event. No output of the library shadows a native event name. |
| Callbacks with several arguments | Outputs with one object: `(nodeDragStop)` emits `{ event, node, nodes }` | An Angular output carries one value. Svelte Flow does the same. |
| `onNodesChange` | `(nodeChanges)`; `(nodesChange)` also exists | `(nodesChange)` is the output of the `nodes` model and carries the new array; `(nodeChanges)` carries the changeset. |
| Controlled or uncontrolled, inferred from which props are passed | Four explicit [state modes](#state-modes) | Angular cannot detect whether an output has a listener ([ADR-0006](../adr/0006-state-modes.md)). |
| `edgesReconnectable` defaults to `true`; anchors appear only when `onReconnect` is passed | `edgesReconnectable` defaults to `false` | Same reason: the option is the switch, because the listener cannot be seen. |
| React queues programmatic `setNodes` calls and applies them together | No implicit batching: each call is one transaction; `flow.transact(fn)` groups | State is readable on the next line, on the server too ([ADR-0015](../adr/0015-commands-transactions-interceptors.md)). |
| React adds the new edge only when uncontrolled; Svelte always; Vue never | The edge is added in two-way, one-way and default mode, never in controlled mode | One rule, tied to the explicit state mode. |
| A second marquee whose first frame finds the same nodes as the last frame of the one before selects nothing (React) | Every marquee starts from an empty selection | Upstream clears the selection and then compares with a set it kept from the previous marquee. |
| A marquee whose pointer is cancelled keeps following the pointer (React) | It ends and the selection from before comes back | A gesture that is cancelled undoes what it did. |
| Resizing a node with `expandParent` or `resizeDirection` can move it or its children along | Nodes stay where they are | A coordinate of 0 counts, a parent grows around the real rectangle, and an excluded axis does not move ([ADR-0027](../adr/0027-resize-differences.md)). |
| Experimental change middlewares, one for nodes and one for edges | Change interceptors that see both in one transaction | History and collaboration need the whole transaction. |
| `useStore`, `useStoreApi` | `injectFlowRuntime()` and the contracts, read with `computed` | There is no store object; the runtime is a set of injectable services. |
| The pan to a focused node uses the node's relative position (React) | It uses the absolute position | The relative position is wrong for child nodes; Vue Flow already uses the absolute one. |
| React and Vue give a node `pointer-events: none`, and an edge the class `inactive`, when it is not selectable, not draggable or focusable, and no handler is registered | Nodes always take pointer events; the class `inactive` is never written | The rule depends on whether a listener exists, which Angular cannot see. Svelte Flow does the same. |
| An `add` change may carry an `index`, which `applyNodeChanges` ignores | The `index` is honoured | The field exists in the type; ignoring it is an upstream omission, and undoing a removal needs it. |
| Key listeners on the document for every flow | The same default; an application may scope keys to the flow element | `keyScope="element"`: only the flow that contains the focus hears a key, so Delete does not empty two diagrams at once ([ADR-0025](../adr/0025-input-rules.md)). |
| Order, number and time of some events, and the first step of an auto-pan | 27 points, each found by sending the same input to both | They follow from one input pipeline, one transaction for each gesture and a step for each frame ([ADR-0030](../adr/0030-conformance-deviations.md)). |

## State modes

```html
<!-- 1. Two-way: the usual choice. The flow applies changes and writes the array back. -->
<wire-loom [(nodes)]="nodes" [(edges)]="edges" />

<!-- 2. One-way: the flow owns its copy; a new array from the parent replaces it. -->
<wire-loom [nodes]="nodesFromServer()" [edges]="edgesFromServer()" />

<!-- 3. Default: an initial value, never re-seeded. -->
<wire-loom [defaultNodes]="initialNodes" [defaultEdges]="initialEdges" />

<!-- 4. Controlled: the flow never changes state. You apply every changeset. -->
<wire-loom
  controlled
  [nodes]="store.nodes()"
  [edges]="store.edges()"
  (nodeChanges)="store.applyNodeChanges($event)"
  (edgeChanges)="store.applyEdgeChanges($event)"
  (connect)="store.addEdge($event)" />
```

In every mode `(nodeChanges)` fires first with a `NodeChangeset` the handler may filter or rewrite, so an application can intervene even in two-way mode. Mode 4 is what state libraries (NgRx SignalStore, a plain signal service) use; `changeset.applyTo(nodes)` does the work, and `nodesState(initial)` / `edgesState(initial)` give a writable signal with `apply(changeset)` for code outside a flow.

**When both write.** The application and the flow may write the same array in the same handler, and neither write is lost. Before the flow writes, it renders the application, so that what you have written comes in, and makes its change on top; where both write the same field of the same element, the later write wins. Your array has the change of the flow when the call returns, so `flow.addNodes(node); save(nodes())` saves the new node. That holds in event handlers. Inside an effect, a render hook, `(selectionChange)` and `(init)`, and in a loop of many calls, your array follows with the next render instead, while the flow itself always has the change at once: read `flow.getNodes()` there. Many calls belong in `flow.transact(() => { … })`, which is one write ([ADR-0031](../adr/0031-when-both-write.md)).

## Custom nodes

```ts
type TaskNode = Node<{ title: string; done: boolean }, 'task'>;

@Component({
  selector: 'app-task-node',
  imports: [Handle, WlNoDrag],
  template: `
    <wl-handle type="target" position="left" />
    <label>
      <input type="checkbox" wlNoDrag [checked]="data().done" (change)="toggle()" />
      {{ data().title }}
    </label>
    <wl-handle type="source" position="right" />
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
<wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="{ task: TaskNodeView }" />
```

Or inline, without a component:

```html
<wire-loom [(nodes)]="nodes" [(edges)]="edges">
  <ng-template wlNodeType="task" let-node>
    <wl-handle type="target" position="left" />
    {{ node.data.title }}
    <wl-handle type="source" position="right" />
  </ng-template>
</wire-loom>
```

Inside a node, `injectNodeContext()` returns the same props as signals (`id`, `data`, `selected`, `dragging`, `isConnectable`, `positionAbsoluteX`, ...), so deeply nested children do not need inputs passed down.

## Custom edges

Edges render inside SVG, which adds two rules: the component selector is a `g` element, and root elements of the template carry the `svg:` prefix.

```ts
@Component({
  selector: 'g[appButtonEdge]',
  imports: [BaseEdge, EdgeLabel, WlNoDrag, WlNoPan],
  template: `
    <svg:g wlBaseEdge [path]="path().path" [markerEnd]="edge.markerEnd()" />
    <wl-edge-label [x]="path().labelX" [y]="path().labelY">
      <button wlNoDrag wlNoPan (click)="remove()">x</button>
    </wl-edge-label>
  `,
})
export class ButtonEdge {
  protected readonly edge = injectEdgeContext();
  private readonly flow = injectFlow();

  protected readonly path = computed(() => {
    const [path, labelX, labelY] = getBezierPath(this.edge.endpoints());
    return { path, labelX, labelY };
  });

  protected remove(): void {
    void this.flow.deleteElements({ edges: [{ id: this.edge.id() }] });
  }
}
```

The label is HTML, declared inside the SVG edge and rendered in the label layer through the portal registry. In development mode the library reports an edge whose elements ended up in the wrong namespace and names the fix.

A label that an application places itself with `*wlPortal` in the declarative mode goes into an `@if (edge.path())`. Until both nodes are measured an edge has no path and `labelPosition()` is `0, 0`, so the label would be seen at the corner of the flow first. The toolbars wait by themselves.

```html
@if (edge.path()) {
  <span *wlPortal="'edge-labels'" [style.transform]="place()">{{ edge.id() }}</span>
}
```

When an edge type differs only in its path, no component is needed: register an `EdgePathFn` and name it in `edge.type`.

```ts
provideWireloom(withEdgePaths({ orthogonal: orthogonalPath }));
```

## The declarative mode

The same runtime without `<wire-loom>`, without a node array and without a type map. Your template is the diagram ([ADR-0016](../adr/0016-two-authoring-modes.md)).

```ts
@Component({
  selector: 'app-board',
  imports: [WlFlow, WlPane, WlViewport, WlEdgeLayer, WlEdge, WlNode, WlHandle, TaskCard],
  template: `
    <div wlFlow [(viewport)]="viewport" (connect)="link($event)" class="board">
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (link of links(); track link.id) {
            <svg:g wlEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
              <svg:path [attr.d]="edge.path()" class="link" />
            </svg:g>
          }
        </svg>
        @for (task of tasks(); track task.id) {
          <app-task-card wlNode [id]="task.id" [(position)]="task.position" [(selected)]="task.selected" [task]="task">
            <span wlHandle type="source" position="right"></span>
          </app-task-card>
        }
      </div>
    </div>
  `,
})
export class Board { /* tasks, links and viewport are the application's own signals */ }
```

- `wlNode` takes its state from inputs and models: `[id]`, `[(position)]`, `[(selected)]`, and the node fields as inputs. Dragging writes `position` back through the model, in a transaction like any other change.
- `wlEdge` exposes `endpoints()`, `path()` and `labelPosition()` through `exportAs`. You draw the path.
- `wlNodeView` and `wlEdgeView` show a node or an edge that is in the flow already, from an array for example. They take `[id]` only, and define nothing.
- Every option, output, gesture, command and inject function works exactly as in the kit, because the kit is built from these directives.
- The two modes can be mixed in one flow. One id has exactly one source; a duplicate is reported.
- Only `primitives.css` is needed (layout and pointer rules). There are no `angular-flow__*` classes unless you add them.

## The composition API

"Composition API" means three things here, and all are supported.

### 1. Inject functions (the hooks)

Every xyflow hook has an `inject…()` counterpart that returns signals. They work anywhere Angular allows `inject()`: components, directives, host directives, services provided in the flow, custom nodes and edges, panels, portals, and siblings under `<wl-flow-provider>`.

| Function | Returns |
|---|---|
| `injectFlow<N, E>()` | The flow instance: `getNodes`, `setNodes`, `updateNodeData`, `deleteElements`, `fitView`, `screenToFlowPosition`, `toObject`, ... plus `transact()` and `commands` |
| `injectNodes()`, `injectNode(id)`, `injectInternalNode(id)`, `injectInternalNodes()` | `Signal<Node[]>`, `Signal<Node \| undefined>`, ... |
| `injectEdges()`, `injectEdge(id)` | Same for edges |
| `injectNodesData(ids)`, `injectEdgesData(ids)` | Only the `data` of the given elements; does not notify on moves or selection |
| `injectNodeConnections({ handleType, handleId, onConnect, onDisconnect })` | Connections of a node or handle |
| `injectViewport()`, `injectOnViewportChange(handlers)` | The viewport signal; lifecycle callbacks |
| `injectConnection(selector?)` | The connection being made |
| `injectInteraction()` | The active gesture: is the user dragging, connecting, selecting, panning? |
| `injectNodeId()`, `injectNodeContext()`, `injectEdgeContext()` | Context of the node or edge the caller renders in |
| `injectKeyPress(keyCode, options)` | `Signal<boolean>` |
| `injectFlowCommands()` | `execute(id, args)` and `canExecute(id)` |
| `injectOnSelectionChange(handler)`, `injectFlowEvent(name, handler)`, `injectChangeInterceptor(fn)` | Subscriptions and interceptors with automatic clean-up |
| `injectNodesInitialized()`, `injectViewportInitialized()` | `Signal<boolean>` |
| `injectUpdateNodeInternals()` | Re-measure nodes after a change the library cannot observe |
| `injectFlowRuntime()` | The runtime contracts, for advanced use |

A handle that changes its size or side is measured again by itself; one that is moved by a `transform` changes nothing the library can observe, so its node says so with `injectUpdateNodeInternals()`, as in React Flow.

Ids may be plain values or signals. Selector-style hooks (`useStore(selector)`) are just `computed(() => ...)` over the contracts; `shallowEqual` is exported for equality.

```ts
@Component({
  selector: 'app-zoom-buttons',
  template: `
    <button [disabled]="!commands.canExecute('viewport.zoomIn')()" (click)="commands.execute('viewport.zoomIn')">+</button>
    <button [disabled]="!commands.canExecute('viewport.zoomOut')()" (click)="commands.execute('viewport.zoomOut')">-</button>
  `,
})
export class ZoomButtons {
  protected readonly commands = injectFlowCommands();
}
```

### 2. Directive composition

Every behaviour of the library is a standalone directive, usable in a template or through Angular's `hostDirectives`:

```ts
@Component({
  selector: 'app-toolbar-button',
  hostDirectives: [WlNoDrag, WlNoPan],
  template: `<ng-content />`,
})
export class ToolbarButton {}

@Component({
  selector: 'app-task-card',
  hostDirectives: [{ directive: WlNode, inputs: ['id', 'position'], outputs: ['positionChange'] }],
  template: `…`,
})
export class TaskCard {}   // a component that is a node by declaration
```

Flow-level features are directives on the flow element. They inject the flow and need no change to the library:

```ts
@Directive({ selector: '[wlFlow][appAutosave], wire-loom[appAutosave]' })
export class Autosave {
  constructor() {
    const flow = injectFlow();
    injectFlowEvent('nodeDragStop', () => localStorage.setItem('flow', JSON.stringify(flow.toObject())));
  }
}
```

Plugins that must run for every node or edge register a function with `provideNodeBehavior()` or `provideEdgeBehavior()`; it runs in that element's injection context, where `injectNodeContext()` works.

### 3. Providers

Behaviour is configured where Angular configures everything else: in providers. A level adds to its parent or overrides it key by key, so an application sets house rules once and one editor can differ.

```ts
// app.config.ts
provideWireloom(
  withDefaults({ minZoom: 0.2, snapToGrid: true }),
  withKeymap({ 'Mod+a': 'selection.selectAll', 'Mod+z': 'history.undo', Escape: 'connection.cancel' }),
  withGuards({ canConnect: portTypesMatch, beforeDelete: confirmDelete }),
  // An interceptor sees every transaction before the application does.
  withChangeInterceptors((changes, next) => next(clampToBoard(changes))),
  withDragModifiers(snapToGuides),
  withMessages(germanMessages),
);
```

```ts
// A guard is a function that runs in the injection context of the flow, so it can inject.
const confirmDelete: OnBeforeDelete = async ({ nodes, edges }) => {
  const dialog = inject(ConfirmDialog);
  return (await dialog.ask(`Delete ${nodes.length} nodes?`)) ? { nodes, edges } : false;
};
```

A gesture is a class that implements `FlowGesture`; a command is a named action with `execute` and `canExecute`. Both are registered the same way as the built-in ones, which is why the built-in ones can be replaced or removed:

```ts
provideWireloom(
  withGestures(LassoGesture),          // the same feature replaces or removes a built-in gesture
  withCommands(completeTasksCommand),  // then bind it: withKeymap({ 'Mod+Enter': 'tasks.complete' })
);
```

A built-in gesture is replaced by one with the same name (the type `BuiltInGesture` lists them) and removed with `withGestures({ remove: 'marquee' })`. `gesturePriorities` has the priorities of the built-in ones, to place your own between them. A chord is written with its modifiers first, `Mod+Shift+z`; `Mod` is Command on macOS and Control elsewhere, and `null` instead of a command removes a binding. The extension packages of wave 7 are built with exactly these tools and nothing else.

## Agents

An AI agent uses a flow through **tools**: commands that describe themselves. Nothing is exposed until the application says so, and what an agent does is validated, runs through the same guards as a gesture, and is one step for undo ([ADR-0017](../adr/0017-agent-tools.md)).

```ts
// app.config.ts, a route, or the providers of one editor
import { withAgentTools } from '@wireloom/primitives/agent-tools'; // from there in the kit too
import { withWebMcp } from '@wireloom/primitives/webmcp';

provideWireloom(
  withAgentTools({
    // Which commands an agent may call. Without `expose`: every command that describes itself.
    expose: ['graph.describe', 'graph.addNodes', 'graph.addEdges', 'graph.moveNodes', 'graph.remove', 'viewport.fitView'],
    // What of a node an agent may see. Without `project`: the public fields and `data` as it is.
    project: { node: ({ id, type, position, data }) => ({ id, type, position, data: { label: data.label } }) },
    // Asked before a consequential command runs. Runs in the injection context of the flow.
    confirm: async (call) => inject(ConfirmDialog).ask(`Let the assistant run ${call.name}?`),
  }),
  withWebMcp(), // register the catalogue with the browser, where the browser has WebMCP
);
```

| Protocol | The agent is | Use | Package |
|---|---|---|---|
| WebMCP | the agent of the browser | `withWebMcp()` | `@wireloom/primitives/webmcp` (1.0) |
| AG-UI | an agent the application runs: a copilot | `injectAgUi()`: tools, context and shared state for the run input, `handle(event)`, `run` | `@wireloom/plugins/ag-ui` |
| A2UI | an agent that answers with interface | `flowCatalog()`: a catalog with a `Flow` component for the A2UI renderer | `@wireloom/plugins/a2ui` |
| anything else, and tests | your code | `injectFlowTools()` | `@wireloom/primitives/agent-tools` |

The built-in tools are the built-in commands (`viewport.*`, `selection.*`, `flow.setInteractive`) and the graph commands: `graph.describe`, `graph.getTypes`, `graph.getNodes`, `graph.getEdges`, `graph.find`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.updateEdges`, `graph.moveNodes`, `graph.remove`, `graph.patch`, `selection.get`, `selection.set`, `viewport.get`. The name of a tool is the prefix and the command id with `_` for `.`, because some agents accept no dots.

`withAgentSettings()` from `@wireloom/core/agent-settings` adds two more, `flow.getSettings` and `flow.setSettings`: an agent sets the options of the flow and adds, changes or hides the background, the minimap and the controls ([ADR-0037](../adr/0037-agents-and-the-canvas.md)). `injectAgentSettings()` hands what was set to the application.

`access: 'full'` lets an agent set what a developer sets: any CSS, class names, HTML attributes, what a person may do with an element, every option that is not read once, and what draws the edges. It chooses one of the `functions` of the application by name ([ADR-0038](../adr/0038-full-access.md)). Only `withAgentCode()` from `@wireloom/primitives/agent-code` lets it write code of its own ([ADR-0039](../adr/0039-agent-code.md)).

A command of your own becomes a tool by describing itself:

```ts
export const completeTasks: FlowCommand<{ ids: string[] }> = {
  id: 'tasks.complete',
  execute: ({ ids }) => inject(TaskService).complete(ids), // returns plain data
  tool: {
    description: 'Mark task nodes as done. Use the ids returned by graph.find.',
    inputSchema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' }, description: 'Ids of task nodes.' } },
      required: ['ids'],
      additionalProperties: false,
    },
    consequential: false, // true: the application is asked first
  },
};
```

`injectFlowTools()` is the door every adapter uses, and the way to test what an agent would do:

```ts
const tools = injectFlowTools();
tools.tools(); // the tools exposed right now: name, description, schemas, statements

const answer = await tools.call('graph_addNodes', { nodes: [{ type: 'task', data: { label: 'Review' } }] });
if (answer.ok) {
  answer.result; // { added: ['task-7'], skipped: [] }
} else {
  answer.error.code; // 'invalid-input' | 'unknown-tool' | 'unavailable' | 'rejected' | 'failed'
}
```

Without `confirm` a consequential command runs, and development mode says so once: undo is then the only safety net.

A call never throws. Its input is checked against the schema before the command sees it, because neither the browser nor Angular does that. Its edit is one transaction with the origin `agent`, so an interceptor, a history plugin and a collaboration binding can tell it from an edit by hand.

WebMCP is a draft standard and Angular's own WebMCP functions are experimental. `withWebMcp()` does nothing on the server and in a browser without WebMCP, and it lives next to tools the application declares through Angular. The contract is in [ADR-0026](../adr/0026-agent-tool-contract.md).

## Typing

`Node<Data, Type>` and `Edge<Data, Type>` are the upstream types. A union of node types flows through inputs, templates and inject functions:

```ts
type AppNode = TaskNode | NoteNode;
const flow = injectFlow<AppNode>();
flow.getNode('1'); // AppNode | undefined, narrowed by `type`
```

Template contexts are typed with `ngTemplateContextGuard`, so `let-node` in `<ng-template wlNodeType="task">` is a `TaskNode` when the flow's node type is known. Event names in `injectFlowEvent` and command ids in `injectFlowCommands` are checked at compile time. Type tests are part of WP-001 and WP-170.

## Server rendering

No extra API is required. To get a complete first paint, give the flow what it cannot measure on the server:

```html
<wire-loom [nodes]="nodes" [edges]="edges" fitView [width]="1200" [height]="700" />
```

with `width`/`height` (or `initialWidth`/`initialHeight`) on the nodes, and `handles` on nodes whose edges should be in the server HTML. Without them the flow still renders and hydrates correctly; it just completes after measuring in the browser. The declarative mode renders on the server in the same way.

## Testing an application

`@wireloom/core/testing` and `@wireloom/primitives/testing` provide component harnesses, a sample driver that performs drags, connections and wheel input without a browser, and a manual clock for transitions and auto-pan:

```ts
TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
```

`@wireloom/primitives/webmcp/testing` adds `provideWebMcpTesting()` and a `WebMcpTestingController` that lists the tools a flow registered and calls one as an agent would, without a browser flag.

## Stability

Public API is recorded in one API golden file per entry point; a change to a golden is a reviewed event. APIs marked `@experimental` in TSDoc may change in minor versions.
