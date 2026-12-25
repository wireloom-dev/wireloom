# Custom edges

Name a component in `[edgeTypes]`. Its context is [`injectEdgeContext()`](/reference/core#injectEdgeContext): the end points, the sides, `data` and `selected`, as signals.

## The SVG namespace rules

Edges are drawn inside an `svg` element. Angular decides the namespace of an element from its template, so two rules apply:

- The selector of the component is a `g` element: `g[appButtonEdge]`.
- An element at the root of the template has the `svg:` prefix: `<svg:g>`, `<svg:path>`. Elements inside such an element do not need it.

In development mode the library reports an edge whose elements ended up in the wrong namespace and names the fix.

A label with HTML goes in `<wl-edge-label>`. It is declared in the edge and drawn in a layer above the canvas.

::sample button-edge.ts

## Only another path

If an edge type differs in its path alone, you need no component: register an `EdgePathFn` with `provideWireloom(withEdgePaths({ name: myPath }))` and set `type: 'name'` on the edge.

## Server rendering

Labels and toolbars are in the HTML of the server and hydrate. An edge has a path there only when the sizes and handles of its nodes are given, see [SSR and hydration](/guides/ssr-and-hydration).

## Live

A custom connection line, the line that follows the pointer while you connect:

::example custom-connection-line

A button in the middle of each edge, in `<wl-edge-label-renderer>`. It puts a new step between two others:

::example insert-step

A toolbar on each edge:

::example edge-toolbar
