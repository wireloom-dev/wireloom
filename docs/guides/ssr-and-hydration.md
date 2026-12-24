# SSR and hydration

A flow renders on the server and hydrates with no extra API. What the server cannot measure, you give it.

## A complete first paint

| Give | So that the server HTML has |
|---|---|
| `[width]` and `[height]` on the flow | the right viewport, also for `fitView` |
| `width` and `height`, or `initialWidth` and `initialHeight`, on each node | visible nodes |
| `handles` on each node | the edges |

Without them the flow still renders and hydrates. A node of unknown size is hidden until the browser has measured it.

With `onlyRenderVisibleElements` the server sends what is in view, and for that it needs the size of the flow. Without `[width]` and `[height]` nothing is in view: the server sends no edges, and only the nodes without `handles`. The browser adds the rest once it has measured the flow.

::sample server-flow.ts

## Rules for your nodes

- Do not touch `window` or `document` in a custom node or edge outside `afterNextRender`.
- Render the same content on the server and in the browser: no random numbers or clock times in the first paint.
- Do not use `ngSkipHydration` for the flow; it does not need it.

## Clicks before hydration

With `withEventReplay()`, which `provideClientHydration()` turns on, a click on a node or an edge from before the hydration is handled after it. On a page with content in a toolbar, an edge label or a viewport portal, events are recorded from the end of the HTML on, and not while it still arrives.

This site is a server-rendered application that uses the library; the live examples are hydrated.
