# ADR-0004: Custom nodes and edges as components or templates

Status: Accepted, confirmed by [ADR-0019](0019-custom-type-context.md) (WP-010) · Date: 2026-12-05

## Context

xyflow lets applications supply their own node and edge renderers: components in React and Svelte, named slots in Vue. In Angular the options are component classes created dynamically and `<ng-template>` references.

Constraints read from the Angular 22.3.2 sources ([platform research](../research/angular-platform.md)):

- `createComponent` accepts signal `bindings`; binding an input the component does not declare is an error in dev mode and silently ignored in production. `reflectComponentType` lists declared inputs.
- A dynamic component's host is created in the SVG namespace only through `ViewContainerRef.createComponent` in an SVG context, since 22.1.4, and reliably only when the anchor is an `<ng-container>` directly inside an SVG element (angular/angular#70465 covers the other anchors).
- Selectors cannot carry a namespace: root elements in the template of an SVG-hosted component need the `svg:` prefix.
- `inputBinding` updates mark every ancestor view dirty; signals read inside a view do not.
- Hydration reuses views created through a container in server order; `createComponent` followed by `insert` does not hydrate.

## Decision

- Both mechanisms are supported for nodes, edges, the connection line and the minimap node: a map of component classes (`[nodeTypes]`, `[edgeTypes]`) and templates declared inside the flow (`wlNodeType`, `wlEdgeType`, `wlConnectionLine`, `wlMiniMapNode`) with typed contexts.
- Components are created through the wrapper's `ViewContainerRef`. Only inputs the component declares are bound.
- The full set of props is always available as signals through `injectNodeContext()` and `injectEdgeContext()`; this is the preferred path for data that changes at pointer frequency.
- Edge components use a `g[...]` selector and are anchored on an `<ng-container>` directly inside the edge's `<svg>`.
- In dev mode the wrappers report: an edge element outside the SVG namespace, an edge component whose selector is not a `g` element, and an unknown node or edge type (falling back to the default type, as upstream).

## Consequences

- Small custom nodes need no component file; reusable ones are ordinary components.
- Edge authors must learn the `svg:` prefix rule; the diagnostics and the documentation carry that.
- The Angular floor is at least 22.1.4 (decision D8 rounds it to 22.2).

## Settled by the spike

Context signals are the primary data path; an input a component declares is bound as well. A per-node injector is not needed: the providers of the wrapper reach the component and, when passed on, the template. The type registries are `NodeTypes` and `EdgeTypes`, a class by name. `inputBinding` does not re-run ancestor templates in a zoneless application; a host binding of the wrapper that reads per-node state does, and is forbidden. Measurements and rules: [ADR-0019](0019-custom-type-context.md).

## Alternatives considered

- **Templates only.** No dynamic component creation at all, but reusable node components would always need a wrapping template, and it is unlike the xyflow API.
- **`NgComponentOutlet`.** No support for bindings or directives on the created component.
- **HTML nodes inside `foreignObject`** (ngx-vflow). One SVG tree, but known Safari styling limitations and unlike upstream DOM.
