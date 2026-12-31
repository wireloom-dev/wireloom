# Edges on a canvas

`@wireloom/renderers/canvas` draws the edges of a flow on a canvas instead of in SVG. One provider turns it on, and no template changes.

```sh
npm install @wireloom/renderers
```

::sample plugins/renderer-canvas/large-flow.ts

Provide it in a component for the flows in it, or in the configuration of the application for all of them. Clicks, the keyboard, reconnecting and the events of edges work as before.

## Is it worth it?

Measure your own flow before you decide. These are the milliseconds for one step in Chromium, the median of three rounds, where 16.7 is 60 frames a second. First with many edges between few nodes, 400 of them:

| Step | 1,000 edges: SVG | canvas | 5,000 edges: SVG | canvas | 20,000 edges: SVG | canvas |
|---|---|---|---|---|---|---|
| Pan | 5.4 | 2.8 | 13 | 3.1 | 40 | 5.4 |
| Zoom | 4.8 | 3.2 | 12 | 3.1 | 38 | 5.4 |
| Drag a node with 20 edges | 6.3 | 4.3 | 19 | 4.6 | 70 | 6.9 |
| Select everything | 36 | 17 | 139 | 50 | 510 | 172 |
| First draw | 224 | 169 | 537 | 240 | 1,453 | 510 |

And with as many nodes as edges, 5,000 of each, all of them in view:

| Step | SVG | canvas | canvas, nodes as pictures |
|---|---|---|---|
| Pan | 46 | 29 | 6.9 |
| Zoom | 37 | 28 | 6.8 |
| Drag a node with 20 edges | 46 | 31 | 15 |
| Select everything | 228 | 153 | 194 |

So it is worth it from about 1,000 edges. In a flow with thousands of nodes the nodes take most of the time, and there the pictures described below help more than anything else. With a few hundred edges stay with SVG: nobody sees a difference, and there is nothing to load. Above about 20,000 edges, and in Firefox from about 5,000, look at [WebGL](/guides/plugins-renderer-webgl).

The computer was a fast one (i9-10900KF, RTX 3080). Without a graphics card SVG can be the faster of the two, so measure there too. Take a difference of less than 20 % as none.

## Change it while the flow runs

`injectEdgeRenderer()` gives you a signal with what draws the edges now. Write `'svg'` or `'canvas'` to it, and with `provideWebglEdgeLayer()` also `'webgl'`:

::sample plugins/renderer-canvas/renderer-switch.ts

The option `renderer` says what a flow starts with. An agent with [full access](/guides/agents#full-access) can change it too.

## What stays in SVG

An edge the canvas cannot draw exactly as the page does stays an SVG element, beside the others in one flow:

- an edge with a component or a template,
- `class`, `className` or `domAttributes`: only the page knows what a rule does,
- a `style` that is a text, that has a property other than `stroke`, `strokeWidth`, `strokeDasharray` and `opacity`, or that refers to something, such as `var(--mine)`,
- a marker you give by the name of your own `<marker>`,
- an edge with an opacity and a marker,
- an edge with a stacking order of its own. The canvas is below all nodes, and an edge with a `zIndex` is between them. **That includes the edges of nodes inside a group**, which the flow raises above it. With `zIndexMode="manual"` it does not, and they are drawn on the canvas.

A selected edge is raised above the nodes, so it becomes SVG while it is selected. When more than 100 are selected at once, they stay on the canvas.

A flow whose edges all look like that has no gain from this package.

## Colours

The canvas reads the variables of the theme, such as `--xy-edge-stroke`, and draws again when one of them changes: another colour scheme, another class around the flow. It does not know your rules for `.angular-flow__edge-path` and the other classes, so say it with a variable or with the `style` of an edge. The size of a label is no variable; give yours with `labelFontSize`.

It notices a change by a transition of one millisecond on the canvas. A stylesheet that switches off every transition with `!important` switches that off too.

## Keyboard and screen readers

A canvas has nothing in it for a screen reader. So there is one tab stop in front of the nodes, with the number of edges as its name. The arrow keys, Home and End go from edge to edge. The edge you are on is a real element with the role and the name an SVG edge has, and it comes into view if it is not. Enter selects it, Escape goes back. In SVG every edge is a tab stop of its own, which nobody wants to pass thousands of.

`messages` has the two texts of the tab stop, for another language.

## Small nodes as pictures

Far away nobody can read a node, and thousands of them are what makes a large graph slow. With `levelOfDetail` a node below a zoom is a picture on the canvas, a rectangle with a text, and its element is not in the page:

::sample plugins/renderer-canvas/app-config.ts

The text is the `label` in the data of the node, unless you give a function for it. Below a zoom of 0.25 there is none.

All nodes in view, the edges on the canvas, without `levelOfDetail` and with it. Milliseconds for one step of a pan, and the memory of the page's own objects:

| | Pan without | Pan with pictures | Memory without | Memory with pictures |
|---|---|---|---|---|
| 10,000 nodes | 72 | 4 | 142 MB | 39 MB |
| 10,000, `onlyRenderVisibleElements` | 102 | 9 | 160 MB | 55 MB |
| 30,000 nodes | 238 | 10 | 416 MB | 106 MB |
| 30,000, `onlyRenderVisibleElements` | 410 | 30 | 468 MB | 154 MB |

Measured on 25 December 2026, before 1.0 (commit `b359909`), three rounds with Chromium on one fast computer (i9-10900KF, RTX 3080) that was limited to 14 of its 20 threads. Measure your own flow on the computers your users have.

**This has a price, so it is off by itself.** Below the zoom you choose:

- **A screen reader finds no nodes**, and the `Tab` key goes to none. If people need your diagram at that zoom without seeing it, do not use this.
- **The search of the browser finds no text** in a node, and nobody can select or copy it.
- **A picture takes no pointer.** A press on it moves the viewport, as beside it. Nobody can click it, drag it or start a connection at it.
- **What is inside a node is destroyed** and made again when it comes back: the text in an input that is not in your data, the state of a component, a video. The toolbar of a node goes with it.
- **An export of the whole diagram as an image** brings all elements back for as long as it takes, so it has your nodes and not the pictures. With thousands of nodes that is a pause, and what is not there after two seconds is missing and named in `problems`. The edges on the canvas are in such an image only as far as the flow shows them, at every zoom and also without `levelOfDetail`, and `problems` names each of them.
- The picture has the colours of the theme and nothing else of your own node: not its shape, its handles or its icons.

What still works is everything that needs no element: the viewport, `fitView`, the minimap, the selection rectangle, moving a selection by its box, the keys for deleting, copying and undoing, changes of your data, and the edges.

These nodes keep their elements at every zoom, and work as always:

- the selected ones, up to 100. More than that are pictures with a wide border;
- the one with the focus. Whoever types in a node goes on typing;
- all of them while somebody drags a node. They go when the drag is over;
- the ones at both ends of a connection somebody makes;
- a node that has not been measured yet. It gets an element for a moment, and is a picture then.

When the zoom goes above the limit again, eight nodes in a frame get their elements back, the ones in view first. The others follow in larger groups while nothing moves; 10,000 of them take about ten seconds. Until then the picture stays where the node will be, so there is no gap. Only edges that the canvas draws bring it into the page: a flow without one, or in a browser without a canvas, has its nodes as always.

The flow zooms out to 0.5 unless you give it another `minZoom`. A good limit is the zoom at which nobody can read your nodes any more, for most 0.3 to 0.4. The first draw is no faster than without the option, because every node is measured once.

`onlyRenderVisibleElements` works together with this, and it is a trade. With it only the nodes in view come back, and close up the page stays small, which a graph with tens of thousands of nodes needs. But as long as thousands of edges are in view, it looks up at every step of a pan which ones they are, and that is the difference between the rows of the table. Up to about 10,000 nodes the pictures alone are enough.

## On the server

The server sends SVG, whatever you provide. The canvas takes over in the first frame after the hydration, and the SVG goes in the same frame. Because every edge is SVG first, a canvas does not make the first render faster there. In a page without server content, an edge the canvas draws never becomes SVG.

If the browser has no canvas to give, or takes it away later, all edges are SVG.

## What looks different

- Neighbours in the list of edges that look the same are drawn in one go. Where they cross, the line of a later one is below the markers and labels of an earlier one.
- The line that shows the keyboard focus runs over the label of its edge, not below it.
- Letters are smoothed in grey, not in colours as some systems do in a page.
- A long press on an edge opens its context menu only after a mouse or a tap has been on it.
