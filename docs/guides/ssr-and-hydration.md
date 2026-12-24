# SSR and hydration

A flow renders on the server and hydrates with no extra API. What the server cannot measure, you give it.

## A complete first paint

| Give | So that the server HTML has |
|---|---|
| `[width]` and `[height]` on the flow | the right viewport, also for `fitView` |
| `width` and `height`, or `initialWidth` and `initialHeight`, on each node | visible nodes |
| `handles` on each node | the edges |

Without them the flow still renders and hydrates. A node of unknown size is hidden until the browser has measured it.

::sample server-flow.ts

## Rules for your nodes

- Do not touch `window` or `document` in a custom node or edge outside `afterNextRender`.
- Render the same content on the server and in the browser: no random numbers or clock times in the first paint.
- Do not use `ngSkipHydration` for the flow; it does not need it.

## One known gap

A page does **not** hydrate yet when a server renders content between the tags of `<wl-node-toolbar>`, `<wl-edge-toolbar>`, `<wl-edge-label>`, `<wl-edge-label-renderer>` or `<wl-viewport-portal>`. The browser reports `NG0502`. Until that is fixed, show such content after the first render in the browser, or keep the page client-rendered.

This site is a server-rendered application that uses the library; the live examples are hydrated.
