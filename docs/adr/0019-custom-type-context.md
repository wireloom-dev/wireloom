# ADR-0019: Custom types are components or templates, fed by context signals

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-010, confirms and completes [ADR-0004](0004-custom-type-hosting.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- `WlNodeType`, `WlEdgeType`, `NodeTypes` and `EdgeTypes` are in the kit (`@wireloom/core`), because only the kit looks types up by name. `NODE_CONTEXT`, `EDGE_CONTEXT` and the two inject functions are in the primitives, as below.
- The kit's node and edge elements provide the context with `createNodeContext(id)` and `createEdgeContext(id)` of the primitives, so `wlNode` and the kit give the same context.
- The connection line and the minimap node follow the same rule: a class or a template, with the contexts `ConnectionLineTemplate` and `MiniMapNodeTemplate`.

## Context

ADR-0004 left open which data path is primary, what a per-node injector costs and what the registry contract is. WP-010 built every mechanism in `spikes/010-dynamic-hosting` on Angular 22.3.4, zoneless, and tested, hydrated and measured it (`node spikes/010-dynamic-hosting/run.mjs`).

Production build, Chromium 158, i9-10900KF, ranges over four runs on a shared machine. Heap is the JS heap. `plain` is the same wrapper and DOM with nothing hosted. "Inputs" is a component with three declared inputs, "context" one with none.

| At 10,000 nodes | plain | template | component, context | component, inputs |
|---|---|---|---|---|
| Creation, µs per node | 14-20 | 22-36 | 29-47 | 37-48 (`Eager` 32-62) |
| Heap, KB per node | 3.1 | 5.3 | 6.8 | 8.2 |
| Move 1 node, ms per frame | 0.1 | 0.1-0.4 | 0.1-0.2 | 0.2 |
| Move 100 nodes, ms per frame | 0.4-0.9 | 0.5-1.0 | 0.6-1.6 | 0.8-1.3 |

At 1,000 nodes the per-node numbers are the same within the noise (inputs: 34-72 µs).

Findings:

1. **`inputBinding` does not re-run ancestor templates in a zoneless application.** It marks every ancestor `Dirty`, but it does so during a refresh, and a zoneless refresh is targeted: the list view ran 0 times per move. The cost of inputs is the bindings themselves.
2. **A wrapper host binding that reads a per-node signal does.** `host: { '[style.transform]': ... }` is evaluated in the parent view, so moving one node re-ran the list view and its `@for`: 7-12 ms per frame at 10k, against 0.13-0.33 ms when an `effect` writes the style through `Renderer2`. The effect also runs on the server and its style survives hydration.
3. **A dedicated `Injector.create` per node costs 480 B and is not needed.** The wrapper's own `providers` reach a created component, and a template when the wrapper's `Injector` is passed to `createEmbeddedView`.
4. **Hydration.** `ViewContainerRef.createComponent` and `createEmbeddedView` reused every server element (55 of 55), zero console messages, development and production. Standalone `createComponent()` + `insert` rebuilt the node components (19 of 29 reused) **without any error or warning**.
5. **Namespace.** A `g[...]` host and its children are SVG when created through a container anchored on an `<ng-container>` inside an SVG element, on the server, after hydration and on the client. `createComponent()` + `insert` gives an XHTML host. The compiler already rejects an unprefixed `<path>` at the root of a component template (NG8001); names that exist in HTML and SVG (`a`, `title`, `style`) and schema escape hatches get through.
6. **Undeclared inputs.** Binding one throws NG0315 in development and does nothing in production.

## Decision

**Both mechanisms are supported; the component class in `[nodeTypes]` / `[edgeTypes]` is the primary one.** It is the xyflow API, it is reusable and testable on its own, and its extra cost over a template (roughly 10 µs and 1.5 KB per node) is small next to the node's DOM. Both go through one hosting directive, so there is one code path to keep. Templates are the lighter choice for small nodes. For one name, a template wins over a class, a class over a built-in.

**Data reaches the user's code as signals.** `injectNodeContext()` / `injectEdgeContext()` serve every prop and are the primary path. A component that declares an input with a prop's name also gets it bound with `inputBinding`, as convenience and parity; nothing else is ever bound. A template receives a stable context object whose getters read the same signals, so the context never changes identity and only the views that read a prop refresh. Signals are created when first read.

**`OnPush` and `Eager` user components both work, with no special handling.** A changed input refreshes the component either way; a context signal refreshes the views that read it. An `Eager` component is also re-checked whenever its wrapper view is refreshed. Data is immutable as upstream: mutating `node.data` in place updates neither.

**Minimum Angular: 22.2.0** (decision D8 and the current peer range stand). The namespace fix is in 22.1.4; this spike ran on 22.3.4 only and did not test older patches.

### Rules for WP-110 and WP-120

- Create in the update pass (`ngOnChanges` of the hosting directive on an `<ng-container>`), never from `afterNextRender` or `@defer`, never with standalone `createComponent()`.
- An edge's anchor is an `<ng-container>` directly inside `<svg:g>`, inside the edge's `<svg>`.
- The list view must not read per-node state, and a wrapper must not read it in `host` bindings. Write position, size and z-index from an `effect` with `Renderer2`.
- Pass the wrapper's `Injector` to `createEmbeddedView`. No `Injector.create` per node or edge.
- Call `reflectComponentType` once per class and cache the bound names.

### The `svg:` prefix rule

The root elements of an edge template (`<ng-template wlEdgeType>`) and of an edge component's template carry the `svg:` prefix: `<svg:path>`, `<svg:g>`. Children of an `<svg:g>` inherit the namespace. A selector cannot carry one, so it is plain `g[appMyEdge]`. A component nested in an edge uses a `g[...]` selector too (`<svg:g appEdgeDot />`).

### Development-mode diagnostics

| Code | When | How |
|---|---|---|
| `edge-selector` | An edge class whose selector is not a `g` element. An unknown SVG element does not render its children | `reflectComponentType(type).selector`, once per class |
| `wrong-namespace` | An edge host, or an element the edge rendered, outside the SVG namespace (`foreignObject` content excluded) | `namespaceURI` at creation; one walk of the edge's `g` in `afterNextRender` |
| `unbound-input` | A declared input that is not a prop name: it is never set, and a required one throws NG0950 | the reflected inputs, once per class |
| `unknown-type` | No template, class or built-in for `type`; `default` is used, as upstream | once per name |

## The contract WP-001 freezes

```ts
// primitives/types. NodeProps and EdgeProps carry upstream's field names, over the WP-006 types.
export type NodeTypes = Record<string, Type<unknown>>;
export type EdgeTypes = Record<string, Type<unknown>>;
export type NodeContext<N extends Node = Node> = { readonly [K in keyof NodeProps<N>]-?: Signal<NodeProps<N>[K]> };
export type EdgeContext<E extends Edge = Edge> = { readonly [K in keyof EdgeProps<E>]-?: Signal<EdgeProps<E>[K]> };
export type NodeTemplateContext<N extends Node = Node> = NodeProps<N> & { $implicit: NodeProps<N> };
export type EdgeTemplateContext<E extends Edge = Edge> = EdgeProps<E> & { $implicit: EdgeProps<E> };

// primitives/tokens. Provided by each wrapper, and by wlNode / wlEdge, in `providers`.
export const NODE_CONTEXT: InjectionToken<NodeContext>;
export const EDGE_CONTEXT: InjectionToken<EdgeContext>;
export function injectNodeContext<N extends Node = Node>(): NodeContext<N>;
export function injectEdgeContext<E extends Edge = Edge>(): EdgeContext<E>;

// The member of the union named `Name`, or the whole union when there is none.
type OfType<N extends { type?: string }, Name extends string> =
  [Extract<N, { type: Name }>] extends [never] ? N : Extract<N, { type: Name }>;

@Directive({ selector: 'ng-template[wlNodeType]' })
export class WlNodeType<N extends Node = Node, Name extends string = string> {
  readonly wlNodeType = input.required<Name>();
  readonly wlNodeTypeOf = input<readonly N[]>(); // types only, never read
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
  static ngTemplateContextGuard<N extends Node, Name extends string>(
    directive: WlNodeType<N, Name>, context: unknown,
  ): context is NodeTemplateContext<OfType<N, Name>>;
}
// WlEdgeType: the same, with `ng-template[wlEdgeType]`, `wlEdgeType`, `wlEdgeTypeOf`.
```

```html
<ng-template wlNodeType="task" [wlNodeTypeOf]="nodes()" let-node let-selected="selected">
  {{ node.data.title }}  <!-- typed by the union member whose type is 'task' -->
</ng-template>
```

Also part of the contract:

- The kit inputs are `nodeTypes: NodeTypes` and `edgeTypes: EdgeTypes`, both `{}` by default.
- `wlNode` provides `NODE_CONTEXT`, so an application component that lists it in `hostDirectives` (forwarding `id`, `position`, `selected` and their change outputs) **is** the node element and its descendants find the context. Writing `wlNode` in the template as well still gives one instance.
- New names for the glossary: `wlNodeTypeOf`, `wlEdgeTypeOf`, `NodeContext`, `EdgeContext`, `NodeTemplateContext`, `EdgeTemplateContext`. Without the `...Of` input a template cannot infer `Data` from a type name.

## Consequences

- Node components need no inputs; those that declare them pay about 1.4 KB and a binding per node.
- The O(N) risk is in the wrappers' bindings, not in `inputBinding`. WP-110 needs a test that moving one node does not refresh the list view.
- Edge authors learn the prefix rule; the compiler catches most mistakes, the diagnostics the rest.
- Not covered: the anchors of angular/angular#70465 other than the chosen one, and Firefox and WebKit (Chromium and jsdom only).

## Alternatives considered

- **Templates only.** Cheapest, but every reusable node needs a wrapping template and the xyflow API is lost.
- **Declared inputs as the only data path.** Cannot reach nested components, and costs a binding per prop per node.
- **A new context object per change** (`ngTemplateOutlet` style). Refreshes every binding of the template for any prop.
- **`Injector.create` per node.** 480 B each for nothing the element injector does not do.
