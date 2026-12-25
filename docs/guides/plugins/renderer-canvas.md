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

| Step | SVG | canvas | canvas, nodes as rectangles |
|---|---|---|---|
| Pan | 46 | 29 | 6.9 |
| Zoom | 37 | 28 | 6.8 |
| Drag a node with 20 edges | 46 | 31 | 15 |
| Select everything | 228 | 153 | 194 |

So it is worth it from about 1,000 edges. In a flow with thousands of nodes the nodes take most of the time, and there the rectangles described below help more than anything else. With a few hundred edges stay with SVG: nobody sees a difference, and there is nothing to load. Above about 20,000 edges, and in Firefox from about 5,000, look at [WebGL](/guides/plugins-renderer-webgl).

The computer was a fast one (i9-10900KF, RTX 3080). Without a graphics card SVG can be the faster of the two, so measure there too. Take a difference of less than 20 % as none.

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

## Small nodes as rectangles

Far away nobody can read a node, and thousands of them are what makes a large graph slow. With `levelOfDetail` a node below a zoom is a rectangle on the canvas:

::sample plugins/renderer-canvas/app-config.ts

It is off by itself, because a hidden node takes neither the pointer nor the focus: nobody can drag or select a node that far away. A selected node and the one with the focus stay as they are. The flow zooms out to 0.5 unless you give it another `minZoom`.

## On the server

The server sends SVG, whatever you provide. The canvas takes over in the first frame after the hydration, and the SVG goes in the same frame. Because every edge is SVG first, a canvas does not make the first render faster there. In a page without server content, an edge the canvas draws never becomes SVG.

If the browser has no canvas to give, or takes it away later, all edges are SVG.

## What looks different

- Neighbours in the list of edges that look the same are drawn in one go. Where they cross, the line of a later one is below the markers and labels of an earlier one.
- The line that shows the keyboard focus runs over the label of its edge, not below it.
- Letters are smoothed in grey, not in colours as some systems do in a page.
- A long press on an edge opens its context menu only after a mouse or a tap has been on it.
