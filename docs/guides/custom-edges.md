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

A page with content between the tags of `<wl-edge-label>`, `<wl-edge-label-renderer>`, a toolbar or `<wl-viewport-portal>` does not hydrate yet when a server renders it. See [SSR and hydration](/guides/ssr-and-hydration).

## Live

A custom connection line, the line that follows the pointer while you connect:

::example custom-connection-line
