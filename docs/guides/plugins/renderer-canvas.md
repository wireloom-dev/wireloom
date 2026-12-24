# Edges on a canvas

`@wireloom/renderers/canvas` draws the edges of a flow on a canvas instead of in SVG. One provider turns it on, and no template changes.

```sh
npm install @wireloom/renderers
```

::sample plugins/renderer-canvas/large-flow.ts

Provide it in a component for the flows in it, or in the configuration of the application for all of them. Clicks, the keyboard, reconnecting and the events of edges work as before.

## Is it worth it?

Measure your own flow before you decide. The canvas alone does not make a large flow faster in general. A browser moves finished SVG at little cost, while a canvas is painted again for every step. This is a flow with nearly as many edges as nodes; with 1,000 nodes and 5,000 edges the canvas is slower for a pan as well. The time of a step on the main thread, compared with SVG (less than 1 is faster), is the median of 3 to 9 pairs of runs in Chromium:

| Step | 1,000 | 5,000 | 10,000 |
|---|---|---|---|
| Select everything | 0.54 | 0.69 | 0.73 |
| Drag 100 selected nodes | 0.85 | 0.86 | 1.11 |
| Drag one node | 1.07 | 1.08 | 1.04 |
| Pan | 0.99 | 0.96 | 1.05 |
| Zoom | 0.90 | 1.04 | 0.84 |
| Pan, nodes as rectangles | 0.41 | 0.24 | 0.24 |
| Zoom, nodes as rectangles | 0.38 | 0.26 | 0.11 |

So it is worth it in two cases: many edges change at once, or people look at thousands of nodes from far away and you turn on the rectangles described below. The rectangles save work for each node, not for each edge. When people mostly move one node or pan, stay with SVG. The runs shared a machine with other work, so take a difference of less than 20 % as none.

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
