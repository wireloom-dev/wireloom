# Edges with WebGL

`@wireloom/renderers/webgl` draws the edges of a flow on the graphics card, for graphs with tens of thousands of edges. One provider turns it on, and no template changes.

```sh
npm install @wireloom/renderers@next
```

::sample plugins/renderer-webgl/large-flow.ts

It is [the canvas layer](/guides/plugins-renderer-canvas) with another way to draw lines. The graphics card draws the lines and the markers, and the canvas on top of them has the labels and the pictures of small nodes. So the options are the same, and so is what that page says about edges that stay SVG, colours, the keyboard, screen readers and the server:

::sample plugins/renderer-webgl/app-config.ts

## Which one?

Milliseconds for one step, the median, for 400 nodes with the whole graph in view and curves without markers. 16.7 is 60 frames a second:

| Step | Edges | SVG | Canvas | WebGL |
|---|---|---|---|---|
| Pan | 1,000 | 5.4 | 2.8 | 2.7 |
| | 5,000 | 13 | 3.1 | 2.6 |
| | 20,000 | 40 | 5.4 | 2.8 |
| | 100,000 | 186 | 16 | 3.3 |
| Zoom | 1,000 | 4.8 | 3.2 | 3.1 |
| | 5,000 | 12 | 3.1 | 3.1 |
| | 20,000 | 38 | 5.4 | 3.1 |
| | 100,000 | 152 | 16 | 3.1 |
| Drag a node with 20 edges | 1,000 | 6.3 | 4.3 | 3.6 |
| | 5,000 | 19 | 4.6 | 4.1 |
| | 20,000 | 70 | 6.9 | 4.4 |
| | 100,000 | 312 | 20 | 7.1 |
| Select everything | 1,000 | 36 | 17 | 18 |
| | 5,000 | 139 | 50 | 51 |
| | 20,000 | 510 | 172 | 175 |
| | 100,000 | 2,606 | 862 | 853 |
| First draw | 1,000 | 224 | 169 | 289 |
| | 5,000 | 537 | 240 | 339 |
| | 20,000 | 1,453 | 510 | 634 |
| | 100,000 | 6,439 | 1,603 | 1,731 |

- **SVG** up to about 1,000 edges. It has your styles and your components, and nothing to load.
- **The canvas** from about 1,000 to 20,000 edges.
- **WebGL** above that. In Firefox it is worth it from about 5,000 edges, because its canvas is slower: at 20,000 edges a pan takes 57 ms on the canvas and 11 with WebGL, and on a screen with two pixels in one 155 and 16.

WebGL makes the drawing faster and nothing else. Selecting everything costs the same as on the canvas, and the first draw about 0.1 seconds more, in which the graphics card gets its program. And it draws lines: when your flow has thousands of nodes, they are what takes the time. For those there is [`levelOfDetail`](/guides/plugins-renderer-canvas), which works the same here: below a zoom the nodes are pictures and their elements are not in the page. Read there what that takes away. A screen reader and the search of the browser do not find such a node, and nobody can click it. With 30,000 nodes in view a step of a pan takes 7 ms instead of 236, and with 10,000 and `onlyRenderVisibleElements` 8 instead of 98, on a computer limited to 14 of its 20 threads.

Measured with Chromium on one fast computer (i9-10900KF, RTX 3080), three rounds, one for SVG at 100,000. Measure your own flow on the computers your users have.

## When there is no WebGL

You need not ask whether the browser has it. The diagram is there in every case, and the layer reports no error:

- Without WebGL2, or when the browser says that it has no graphics card for it, the canvas draws the lines too.
- A browser may take the graphics card away at any time, for example after the computer slept. The canvas draws the lines at once, also in the middle of a drag, and WebGL goes on when the browser gives it back.
- The same happens when a graph does not fit into the memory of the graphics card.
- Without a canvas all edges are SVG.

**Many flows on one page.** Every flow with this layer has a WebGL context of its own, and a browser gives a page about 16. When there are more, it takes the oldest one back, and the canvas draws the lines of that flow. For a page with many small diagrams the canvas layer, or SVG, is the better choice from the start. A flow that is destroyed gives its context back at once, so closed ones do not count. Firefox writes "WebGL context was lost." to the console when that happens; it means nothing.

## What looks different

The picture is the one of the canvas but for the way edges of lines are smoothed: averaged over a pixel and the eight around it, no place differs by more than 40 of 255 steps of grey in our tests. Besides that:

- All markers are above all lines, and all labels above both. On the canvas and in SVG a later edge may run over the marker of an earlier one.
- Curved lines are drawn before straight ones, not in the order of the list. It is to be seen where lines of different colours cross.
- Where a dash of a wide line goes around a corner, a small triangle at the inside of the corner may be missing.
