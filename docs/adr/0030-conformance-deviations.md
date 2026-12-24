# ADR-0030: Where the same input leads to something else than in React Flow

Status: Accepted · Date: 2026-12-24 · Proposed by WP-304

## Context

The conformance suite (`e2e/conformance`) sends the same real input to a page with `@xyflow/react` 13.0.3 and to one with this library, and compares positions, selection, edges, viewport, what is drawn and the events after every input. It ran 195 written scenarios and 820 generated ones. Every difference has to be a fault or a decision. Most were decided before: the table in [public-api.md](../architecture/public-api.md), ADR-0021, ADR-0025, ADR-0027 and ADR-0029. The ones below follow from how the runtime is built, but nobody had written them down.

The faults the suite found are not here. They are repaired, one request each in `plan/icr/WP-304-*.md`.

The upstream file for each point is given in brackets, at the pinned commit unless it says otherwise.

## Decision

We keep these, on purpose. The numbers are the ones `e2e/conformance/known.ts` refers to.

**Gestures**

1. **A drag without a threshold is told with its first movement**, or as a whole at the release. React Flow starts it at the press (`XYDrag`, `start`). A start at the press would take the click from the buttons in a node.
2. **`resizeStart` is told with the first movement.** React Flow tells it at the press (`XYResizer`, `start`), also when nothing is resized.
3. **A press that became a connection is no click.** In React Flow a connection or a reconnection that ends over the element it began at also clicks that element, and one that comes back to its handle leaves a connection by click behind, because the browser makes a click of any press and release on one element (`NodeWrapper`, `EdgeWrapper` and `Handle`, `onClick`). The user has dropped a connection and not clicked.
4. **Movements by the program tell `moveStart` too**, so every `moveEnd` has a start. React Flow tells `move` and `moveEnd` only (`XYPanZoom`, `createPanZoomStartHandler`).
5. **A movement by the program to where the viewport is tells nothing.** React Flow tells `move` and `moveEnd`, in every frame of an auto-pan that has reached the `translateExtent`.
6. **A drag on the minimap is one movement by the user**, with one start and one end, and carries the event. React Flow makes every step a movement by the program (`XYMinimap`).
7. **`moveEnd` is told when the movement ends.** React Flow waits for a timer, of 150 ms while `panOnScroll` is on or the pan key is held (`createPanZoomEndHandler`). The turns of one pinch on a touchpad are one movement here.
8. **Hover events follow the pointer.** They are told from the inside out, until a press has become a gesture, and only when the pointer moves. React Flow gets them from the browser, from the outside in, and the browser also makes some up after something moved below a pointer that rests.
9. **A finger does not hover.** The browser makes mouse events of a tap, and React Flow passes them on.
10. **Each finger of a pinch moves the viewport when it moves**, so two fingers that move in one frame tell `move` twice, with a step between. d3-zoom gets both in one `touchmove`.

**Keyboard**

11. **Escape on an element that is not selected does nothing.** React Flow selects the node, because Escape goes through the code of a click, and takes the focus from the edge (`NodeWrapper` and `EdgeWrapper`, `onKeyDown`).
12. **Arrow keys that move nothing write nothing.** React Flow writes the old positions again (`useMoveSelectedNodes`).

**Options**

13. **`elevateNodesOnSelect` counts at once** for the nodes that are selected already. React Flow applies it when a node changes the next time (`adoptUserNodes`).

**Auto-pan**

14. **The pan stops where a node held by its extent has no way to go**, as at the pinned commit (`constrainAutoPan`). The published package is older and goes on.
15. **An auto-pan makes its first step in the next frame.** When a drag, a marquee or a connection begins at the border already, React Flow makes that step at once and stays one step ahead (`XYDrag`, `Pane`: `autoPan()` is called from the handler of the movement). For a node it uses the place of the press, so the canvas moves once even if the pointer has left the border by then. All steps here belong to a frame, so the distance does not depend on how the browser delivers the pointer.
16. **A dragged node stays under the pointer when the `translateExtent` cuts a step short.** React Flow moves it by the whole step, so it drifts away from the pointer (`XYDrag`, `autoPan`: `lastPos` moves by the velocity and not by what the viewport did).

**State**

17. **While a node is resized the bound array has the size it was given.** React Flow measures the element meanwhile and writes whole pixels, so the size jumps by up to half a pixel between two frames.
18. **`selectionChange` is told once, after the render that follows the change.** React Flow does the same, but React renders between the second click and the double click, which come from one release, so there it is told between them.
19. **The corner a marquee began at stays where it is on the canvas** while a transition moves the viewport. React Flow puts it there with the next movement of the pointer (`Pane`, `commitUserSelectionRect`).
20. **A right click on a node opens the menu of the node only.** On a node that cannot be dragged, and with `panOnDrag` for the right button, React Flow tells `paneContextMenu` as well (`createPanZoomEndHandler` does not ask what was pressed).
21. **A marquee is not lost to the browser.** After one marquee Chromium can take the next one for a native drag of what it thinks is selected, and cancels the pointer. React Flow keeps the unfinished marquee on the screen and never tells `selectionEnd`. Here the pointer is captured by another element, and the drag does not begin. During a gesture the pipeline also refuses a native drag that does begin.
22. **`nodeDoubleClick` is told when the double click zooms too**, which it does on a node that cannot be dragged. In React Flow d3-zoom stops the event on its way to React, so the application does not hear of it.
23. **`clickConnectEnd` comes after `paneClick`** when a click on the pane gives up a connection. React Flow tells it first (`Pane`, `onClick`). The gestures are made on the first press and the events of the pane with the flow, so the pane is told first. Only a handler that reads the connection in `(paneClick)` can tell, and the order would cost every flow its gestures at the start, or a contract between the two features.

**Methods of the instance**

24. **`updateNode` and `updateNodeData` ask for a change of the type `update` or `data`**, which names the fields that change. React Flow asks for a `replace` with the whole node (`useReactFlow`, `updateNode`), which would undo what another change has written to the node meanwhile (ADR-0021).
25. **`fitView()` begins at once** when the nodes are measured. React Flow puts it in a queue and begins after its next render (`useReactFlow`, `fitView`), so a transition is a frame behind ours and ends at the same viewport.

**Added by the seeds 621 to 820**

26. **A pinch leaves no connection behind.** When its first finger went down on a handle, the pinch takes that press over. In React Flow d3-zoom keeps the end of the touch from the document, so the handle goes on waiting (`XYHandle`, `onPointerDown`), and the next movement of any pointer begins a connection.
27. **A finger on a node drags it while another finger is down**, so two people or two hands can move two nodes (US-111-03). The other finger does not pan meanwhile, because one gesture moves things at a time (ADR-0025). React Flow gives a drag up as soon as there are two touches (`XYDrag`, `abortDrag`). A finger that lands on the canvas after one on a node makes a pinch in both.

## Consequences

- An application that moves from React Flow sees these in the order or the number of events. None of them changes where a node, an edge or the viewport ends, except 14, 15 (by one step of the auto-pan), 16 and 27.
- A new difference fails the suite until it is in `known.ts`, with an interface change request or with a point here or in another decision. An entry that nothing shows any more fails it too.
- The migration guide (WP-320) can take this list over.

## Alternatives considered

- **Match React Flow in all of them.** Possible for 1, 2, 4, 5, 6 and 12, and worse for the user or the application each time. 8 and 9 depend on events the browser makes up, which the input pipeline exists to avoid.
- **Loosen the comparison** (sort the events, leave out hover). It would hide the next fault in the same place.
