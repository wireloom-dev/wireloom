# ADR-0034: No separate mode for a hundred thousand nodes; its parts go into the library

Status: Accepted · Date: 2026-12-24 · Concerns: [ADR-0006](0006-state-modes.md), [ADR-0021](0021-entity-store-rules.md), [ADR-0023](0023-edge-layer.md)

## Context

WP-424 asked what it takes to edit a graph of a hundred thousand nodes, and whether that should be a supported mode. It measured the library without a change, built a prototype for what limits it, and measured the same again.

All numbers: Chromium on Windows, Core i9-10900KF, GeForce RTX 3080, 1200 × 800, a quiet machine. A step is the time from one frame to the next without a limit by the screen, as the median; the range is the lowest and highest median of the rounds. Nodes have a label and two handles, there are 1.2 edges for each node, `onlyRenderVisibleElements` is on and the canvas layer draws the edges. **This is a fast computer.** The first measurements were made before the processor of the machine was capped (14 of 20 threads, low priority), the comparisons marked "capped" after it. The library and the prototype at 10,000 and 100,000 nodes were measured again with the cap: the steps above 5 ms came out the same or up to 13 % faster, the first picture up to 24 % faster. The cap does not change a conclusion.

### What limits the library today

At zoom 1, with about 45 nodes in view, milliseconds for each step:

| Nodes | Pan | Zoom | Drag 1 | Drag 1,000 | Select 1 | Select all | Add or delete | First shown | Memory, MB |
|---|---|---|---|---|---|---|---|---|---|
| 1,000 | 2.2 (1.7–3.1) | 2.4 | 1.9 | 36 (27–67) | 1.0 | 9.5 (7–17) | 4.1 | 90 | 6 |
| 5,000 | 1.8 | 2.3 | 2.3 | 31 (30–36) | 1.0 | 23 (22–34) | 9.2 | 173 | 24 |
| 10,000 | 1.6 | 2.1 | 2.5 | 31 (30–37) | 1.3 | 44 (43–46) | 14.5 | 265 | 47 |
| 30,000 | 1.5 | 1.7 | 4.1 | 32 | 2.2 | 130 | 43 | 529 | 114 |
| 100,000 | 1.5 | 2.4 | 11.8 (10–13) | 38 (35–44) | 7.4 | 508 (487–610) | 206 (201–216) | 1,671 | 350 |

With the whole graph in view, or as much as fits at zoom 0.25:

| Nodes | In view | Pan | Zoom | Drag 1 | Drag 1,000 | Select 1 | Select all | First shown | Elements | Memory, MB |
|---|---|---|---|---|---|---|---|---|---|---|
| 10,000 | about 650 | 8.1 | 14.4, 95th percentile 37 | 7.0 | 42 | 4.2 | 71 | 340 | | |
| 1,000 | all | 8.9 | 8.9 | 8.0 | 44 | 10.5 | 41 | 234 | 9,048 | 53 |
| 5,000 | all | 58 (57–61) | 36 | 40 | 72 | 51 | 214 | 831 | 45,048 | 248 |
| 10,000 | all | 120 | 74 | 88 | 124 (116–161) | 111 (108–135) | 453 | 1,531 | 90,048 | 480 |

So **the number of nodes in the graph is not what limits it, the number in view is**. Near, a graph of 100,000 nodes pans, zooms, and drags and selects a node within a frame. What does not fit, in the order in which people meet it:

1. **More than about 1,500 to 2,000 nodes in view.** At 10,000 the browser's own work, the style, layout and paint of 90,000 elements, is 59 of the 133 ms of a pan, 66 of the 86 of a zoom and 120 of the 135 of a selection, in the run with the profiler. The rest of a pan is mostly the signals of the nodes and edges in view. `levelOfDetail` of the canvas layer draws rectangles, but keeps the elements and only hides them. It halves a zoom (74 to 32 ms) and does little for the rest: 89 ms for a pan at 10,000, 566 ms at 30,000, 4.7 s to load.
2. **Dragging many**, at any size, about 30 ms for 1,000 nodes, six sevenths of it script. A dragged node counts as in view, so all 1,000 get an element and are written at each step, although 45 can be seen.
3. **Selecting everything, adding and deleting**, which go through the whole graph. Adding one node to 10,000 takes nearly a frame. The time is spent on making the list, its index and the order of the entries again.
4. **Loading and memory**, 17 ms and 3.5 MB for each 1,000 nodes. No single part stands out: a copy of each node, its signals, the grid.

Two smaller things came out of the profiles. The canvas layer follows the z-index of every edge, which is 12 of the 14 ms of a drag at 100,000 nodes ([request](../../plan/icr/WP-424-raised-edges.md)). Selecting one node builds the array of the application again, which is most of its 7 ms.

### The prototype

`spikes/424-xl-mode`, with the public API only. Edit a graph with it: select, drag one or many, pan, zoom, connect, add, delete, undo.

- **The document is typed arrays** in a worker. The page has a copy of the columns that it draws and searches. A node has 16 letters of label, a place and flags there; its object is made when somebody edits it.
- **Two draw calls** of WebGL2, one for all edges and one for all nodes. An edge knows the numbers of its nodes and reads their places from a texture, so a moved node is one write, and a drag of any selection is one offset.
- **Labels are sprites**: one texture of glyphs, made once. No text is measured or laid out in a frame.
- **A lens**: from zoom 0.5 the nodes in view are real nodes in a real `<wire-loom>`, up to 400, eight new ones in a frame. Until then their pictures stand for them. It uses gestures, commands and events of the library for everything else.

The same steps with it, at 100,000 nodes, both sides capped, two rounds:

| | Pan | Zoom | Drag 1 | Drag 1,000 | Select all | Add or delete | First shown | Memory, MB |
|---|---|---|---|---|---|---|---|---|
| Library, near | 1.2–1.6 | 1.4–1.5 | 10.5–10.8 | 34–35 | 484–525 | 187–189 | 1,482 | 350 |
| Prototype, near | 1.0–1.2 | 1.2 | 0.7–0.9 | 2.9–3.3 | one frame later | one frame later | 290 | 95 |
| Prototype, everything in view (not capped) | 0.2–0.5 | 0.2–0.5 | 0.2–0.5 | 0.2–0.5 | one frame later | one frame later | 300 | 91 |

"One frame later": the worker answers, and the next frame shows it. The page itself works for 0.3 to 4 ms. The time of the graphics card comes on top and is the same for every step: 1.6 to 2.4 ms near, 0.9 to 1.5 ms with everything in view.

With a processor that is four times slower (Chromium's throttling, one round): dragging one node 50 ms in the library and 6 in the prototype, dragging 1,000 nodes 182 and 16, panning 7 and 4, the first picture 8.0 and 0.6 seconds.

### The largest graph that stays interactive

| | 16.7 ms for each frame | 33 ms | What it is then |
|---|---|---|---|
| Library, nodes in the graph, 45 in view: pan, zoom, drag and select one | 100,000, the largest measured | more, not measured | Signals of every edge |
| Library: add and delete | about 12,000 | about 23,000 | Lists made again |
| Library: select all | about 3,000 | about 7,500 | One write for each node and edge |
| Library: drag 1,000 selected | at no size | at every size to 30,000, roughly (31 to 36 ms) | Elements for all that move |
| Library, nodes in view | about 1,600 | about 3,000 | Layout and paint of the elements |
| **Prototype** | **1,000,000** | **about 2,000,000, extrapolated** | The graphics card |

Numbers with "about" are interpolated between the measured sizes. For the prototype, on a screen with 100 frames a second:

| Nodes | Frame, near | Frame, everything in view | Graphics card, near | Undo of a move of all | First shown | Memory, MB |
|---|---|---|---|---|---|---|
| 100,000 | 10.0 | 10.0 | 2 | 10 | 450 | 94 |
| 300,000 | 10.0 | 10.0 | 5 | 10.8 | 1,100 | 277 |
| 1,000,000 | 16.3–16.9, 95th percentile 22 | 10.0 | 15–16 | 22 | 3,400–3,700 | 885 |
| 1,500,000 | not measured with the screen | not measured with the screen | 23 | 36 | 5,200–7,800 | 815 |
| 2,000,000 | does not load: the file is longer than a string may be | | | | | |

Near takes longer than far because the graphics card runs through every node and edge of the graph at each frame, and the rectangles are larger. Drawing only what is in view would move this limit, and nobody needs it to.

## What the mode costs in features

| | In the lens | Everywhere else |
|---|---|---|
| Custom node components | As always | A rectangle, a colour, 16 ASCII letters. An application that wants more writes a shader or draws sprites of its own |
| Accessibility | As always | Nothing: the nodes are not in the document, cannot have the focus, and a screen reader hears only how many are selected |
| Search in the page | As always | Finds nothing. An own search over the columns takes 4 to 9 ms, and an application must show it |
| Styling | As always | No CSS, no theme, no class of a node. Values must be given to the renderer |
| Server rendering | Possible for the lens | None. The picture appears with WebGL |
| Export | As always | `toObject()` and an image of the graph need a way of their own. Getting the document out of the worker takes 260 to 490 ms |
| State | `Node[]` in a signal | Columns behind asynchronous commands. A result comes one frame later. `[(nodes)]`, `updateNodeData`, connection guards, interceptors and plugins that read the state do not see the graph |
| Groups, edge types, markers, edge labels, handles other than top and bottom, resizing, z-index | As always for nodes, edges are pictures | Not built. Each one is work in the renderer and in the document |

The state is the largest cost. Everything written against `NodesState` and `EdgesState`, which is most of the kit and all plugins, would need a second version or work only for the nodes in the lens. It would be a second product beside the library.

## Proposals for everybody

In the order of gain for cost. The gains are estimates from the profiles and from the prototype, not measurements of a changed library, unless it says so.

| | Proposal | Expected gain | Cost |
|---|---|---|---|
| 1 | Count raised edges without reading all of them ([request](../../plan/icr/WP-424-raised-edges.md)) | Drag of one node at 100,000: 14 to about 4 ms | A few lines in the canvas layer |
| 2 | A dragged node out of view gets no element. Only the one under the pointer must stay | Drag of 1,000 nodes: about 30 to 15–20 ms at every size, the least certain number here | Small, in the spatial service. A node without a measured size still needs its element |
| 3 | Adding, deleting and selecting do not go through the whole graph: append to the lists and indexes, and make the array of the application again once in a frame | Add and delete at 10,000: 14 to about 3 ms, at 100,000: 206 to about 30 ms. The array itself stays linear | Medium, in the entity states, where ordering is subtle |
| 4 | `levelOfDetail` takes the elements away instead of hiding them, in slices, and draws the label from a cache of glyphs, in the WebGL layer of WP-422 | Everything in view at 10,000: 120 to under 5 ms for a pan, and a tenth of the memory. The prototype shows the picture itself is not the limit | Medium. The kit needs a filter for the nodes that get an element. Accessibility and search in the page end below that zoom, so it stays an option |
| 5 | The WebGL layer reads the places of nodes from a texture | Drag of 1,000 nodes: the part of the edges, a few ms | Medium, and only straight and Bézier edges between known handles can do it |

Not proposed:

- **The state in a worker.** The same document in the page itself does everything within a frame at 100,000 nodes: 0.4 ms of script to undo a move of all, 1.7 ms to select all, and the result is in the same frame. The worker only keeps the page free while it loads, 0.2 seconds at 100,000 nodes and 2.8 at a million, and it needs nearly twice the memory (94 instead of 54 MB). With the objects of the library in it, one copy of the graph to the page takes 300 ms, and the new places of all nodes 114 ms. What makes the prototype fast is that it writes few bytes, not where it does that.
- **Typed arrays as the state.** They are the reason for the memory and the load time of the prototype, and they cannot hold the objects of an application.
- **Making nodes in slices behind their pictures.** Tried in the prototype, no gain with a label and two handles: a fast flight over the graph has a 95th percentile of 6.1 ms with slices and 5.5 without. It may help with heavy components. That is not measured.

## What is not known

- Other computers: integrated and mobile graphics, and other browsers than Chromium. A slower graphics card lowers the limit of the prototype directly, a slower processor the ones of the library.
- Whether real node components, which are larger than a label and two handles, move the limit of what is in view. They must: it is the browser's work for each element.
- What the proposals gain. None is built.
- How the prototype behaves with long labels, other scripts and groups. It has none.

## Decision

**Against a supported XL mode.** The proposals 1 to 4 are taken up in the library: 2 and 3 with WP-312, 1 and 4 in the renderers. 5 waits until somebody needs it.

 The library edits 100,000 nodes today as long as people work near, and the prototype is so fast because it leaves out what Wireloom is for: Angular components as nodes, in the state of the application. The worker, the part that costs the most in the API, is the part that gains least.

What limits the library can be fixed one by one in the library, without a mode, and most of it helps at sizes that people really have. The prototype stays in `spikes/` as the proof of the techniques. It is not published.

Say in the documentation what is measured: with `onlyRenderVisibleElements` and an edge layer, up to 100,000 nodes in the graph and up to about 1,500 in view on a fast desktop computer.

What follows from it: nobody maintains a second state and a second renderer of nodes, and Wireloom makes no promise beyond the sizes above. An application that must show and move several hundred thousand nodes at once has to build that itself or take a library made for it; the prototype shows how, on the public API. The decision is worth another look when somebody brings a real graph with more than 100,000 nodes that people edit from far away.
