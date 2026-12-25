# ADR-0033: Deviations from upstream

Status: Accepted · Date: 2026-12-24 · From the review of WP-310

## Context

Parity comes first: behaviour matches xyflow at the pinned commit unless a decision says otherwise, and where React Flow, Svelte Flow and Vue Flow differ, React Flow is the reference. Many places where this library differs were written down only in the report of a work package or in a row of [public-api.md](../architecture/public-api.md). An application that moves here has to find them in one place.

Differences that already have a decision of their own stay where they are: the state modes (ADR-0006), transactions (ADR-0015), the input rules (ADR-0025), portals (ADR-0020), the entity store (ADR-0021), resizing (ADR-0027 and ADR-0029), refreshing views (ADR-0028), the order and time of events (ADR-0030) and two writers (ADR-0031). This record holds the rest. Each point was checked in the code.

## Decision

We keep these, on purpose. "Upstream" is React Flow where no other library is named. The numbers are what `e2e/conformance/known.ts` and the parity matrix refer to.

### The API

| # | Upstream | Here | Why |
|---|---|---|---|
| 1 | `onError` | `(flowError)` | An output named `error` would be confused with the native DOM event. |
| 2 | Callbacks with several arguments | Outputs with one object: `(nodeDragStop)` emits `{ event, node, nodes }` | An Angular output carries one value. Svelte Flow does the same. |
| 3 | `onNodesChange` | `(nodeChanges)` carries the changeset, `(nodesChange)` the new array | `(nodesChange)` is the output of the `nodes` model. |
| 4 | Controlled or uncontrolled, inferred from the props | Four explicit state modes | Angular cannot see whether an output has a listener (ADR-0006). |
| 5 | `edgesReconnectable` defaults to `true`; anchors appear only with `onReconnect` | It defaults to `false` | The option is the switch, because the listener cannot be seen. |
| 6 | Programmatic writes are queued and applied together | Each call is one transaction; `flow.transact(fn)` groups | State is readable on the next line, on the server too (ADR-0015). |
| 7 | React adds a new edge only when uncontrolled, Svelte Flow always, Vue Flow never | It is added in two-way, one-way and default mode, never in controlled mode | One rule, tied to the state mode. |
| 8 | Change middlewares, one for nodes and one for edges | Change interceptors that see both in one transaction | History and collaboration need the whole transaction. |
| 9 | `useStore`, `useStoreApi` | `injectFlowRuntime()` and the contracts, read with `computed` | There is no store object. |
| 10 | Key listeners on the document for every flow | The same default; `keyScope="element"` gives a key only to the flow with the focus | Delete must not empty two diagrams at once (ADR-0025). |
| 11 | Order, number and time of some events, and the first step of an auto-pan | The points of ADR-0030 | One input pipeline, one transaction for each gesture, a step for each frame. |
| 12 | Vue Flow: `isConnectable` as a number or a function on a handle | A boolean `connectable`, `isValidConnection` and the `canConnect` guard | One place decides whether a connection may be made. A limit for each port is the ports plugin. |
| 13 | Vue Flow: `updateConnection` moves a running connection from the program | Only `connection.cancel` | A connection is a gesture of the input pipeline, and React Flow and Svelte Flow have no such method. |
| 14 | Vue Flow: `reset` puts the store back to its start | No method | The options are inputs and the data belongs to the application, so there is no store to reset. React Flow and Svelte Flow have none either. |
| 15 | `MiniMapNode` takes `onClick` | The context of `wlMiniMapNode` has none; a click is `(nodeClick)` of `<wl-minimap>` | Listeners are attached by the input pipeline only, and a shape of your own is clicked like the built-in one. |

### Data, types and messages

| # | Upstream | Here | Why |
|---|---|---|---|
| 16 | Error messages 001, 013 and 014 name React Flow's parts and link to its help | They name our parts and have no links | Upstream's pages do not describe this library. |
| 17 | `label` is any React node, `domAttributes` any HTML attribute | `label` is `string \| number`, `domAttributes` a flat record | The kernel is pure, and saved data is text. |
| 18 | `domAttributes` leaves some names out by their type | A node also drops `id`, `class`, `style`, `draggable`, `contenteditable`, raw HTML and every `on…` handler; an edge drops the handlers | Data is not code, and these names have their own fields. |
| 19 | `calculateNodePosition` throws a `TypeError` for an unknown node | It reports error 012 | A code says what is wrong. |
| 20 | `changeParent` to a node inside the node itself is not checked | It is refused with error 103 | A cycle of parents has no position. |
| 21 | An edge whose node is missing is left out without a word | It is reported as `missing-node` | The mistake is found where it is made. |
| 22 | Of two handles of a node with one type and id the first is used, silently | The last is used, and `duplicate-handle` is reported | Both are a mistake of the application; ours says so. |

### Handles and connections

| # | Upstream | Here | Why |
|---|---|---|---|
| 23 | The handle that is closest is found by a strict comparison of ids | A handle without an id and one with `null` are the same | Upstream can return the start handle while it is declared and not measured. |
| 24 | A start handle with `connectable: false` is stopped by `pointer-events` of the stylesheet | The session declines it | Behaviour must not depend on a stylesheet, which a headless flow may not have. |
| 25 | A connection ends when the last finger goes up | It ends when the finger that draws it goes up | Another finger has no part in it. |
| 26 | `onConnect` of a `<Handle>` is told for a connection the user makes | `(connect)` and `(disconnect)` of `<wl-handle>` follow the edges, also when the program changes them or the handle changes its id; the edges it starts with are not told | As Svelte Flow: the two outputs are a pair about the edges. The connection the user makes is `(connect)` of the flow. In controlled mode the handle hears of it when the application adds the edge. |
| 27 | A connection by two clicks asks the validator of the second handle | It asks both | A handle that refuses a drag refuses a click too. |
| 28 | (reconnection) only the validator of the flow is asked | The one of the handle that stays is asked as well | The same rule as for a new connection. |
| 29 | A click connection has no cancel of its own | `connection.cancel` ends it with `(clickConnectEnd)` | It ends with the event of its own kind. |
| 30 | An anchor is drawn when the edge may be reconnected | An anchor the application places works without `edgesReconnectable`; only the edge's `reconnectable` holds it back | As Svelte Flow: placing the anchor is the choice. |
| 31 | A reconnection that gets the id of another edge makes two edges with one id | The edge keeps its id | The state has one edge for each id, and one would be lost. |

### Selection, dragging, keys and resizing

| # | Upstream | Here | Why |
|---|---|---|---|
| 32 | The changes of a new selection are in the order of the list | The ones that deselect come first | They are computed from the selected ids, without walking every element. The result is the same. |
| 33 | A second marquee whose first frame finds the same nodes as the last frame of the one before selects nothing | Every marquee starts from an empty selection | Upstream compares with a set it kept from the previous marquee. |
| 34 | A marquee whose pointer is cancelled keeps following the pointer | It ends and the selection from before comes back | A gesture that is cancelled undoes what it did. |
| 35 | `onSelectionChange` is told once with empty lists when the flow starts | Nothing is told for an empty selection at the start | Nothing has changed. |
| 36 | Nodes and edges can lose their pointer events and get the class `inactive`, depending on the registered handlers | Nodes always take pointer events; the class is never written | Angular cannot see whether a listener exists. Svelte Flow does the same. |
| 37 | A finger can press while a mouse is pressed | The second kind is declined until the first is up | Two kinds of pointer would move one viewport two ways. Fingers on the same point keep the zoom. |
| 38 | A second finger drops a node drag | A pinch ends it with a stop event, and the node stays where it is | Every start has a stop. |
| 39 | The multi-selection key counts for every drag | It is ignored for a second node dragged by another finger | It would take the first node along. |
| 40 | The class `dragging` marks the pressed node | Every dragged node has it | It follows the field `dragging` of the node. |
| 41 | A chord with Shift needs the letter in upper case | The case of a letter does not matter beside a modifier | `Shift+z` is what people write. |
| 42 | A letter released after Shift can stay held until the window loses the focus | A release is also known by its `code` | The key must not stay down. |
| 43 | Held modifiers are remembered | Commands trust the flags of the event, and with Meta a chord is tried again without the other keys | `Mod+z` then `Mod+a` works on macOS, which hides the release of `z`. |
| 44 | A chord with a modifier runs behind `nokey` | It runs no command there | An area that keeps its keys keeps all of them. Key presses read with `injectKeyPress()` keep upstream's rule. |
| 45 | Arrow keys move the selection with any modifier | With none or with Shift | Other chords belong to the browser and the application. |
| 46 | The pan to a focused node uses its position relative to the parent | It uses the absolute position | The relative one is wrong for a child node. Vue Flow uses the absolute one. |
| 47 | `applyNodeChanges` ignores the `index` of an `add` change | It is honoured | The field is in the type, and undoing a removal needs it. |
| 48 | A resize goes on when its control is removed | It is cancelled, and the node returns to its start | A gesture whose element is gone is cancelled, for every gesture. |

### Fitting the view and intersections

| # | Upstream | Here | Why |
|---|---|---|---|
| 49 | `fitView()` without nodes waits for some | It answers `false` after the next render | A promise is settled, and no later fit moves a viewport the user has moved. |
| 50 | The first fit uses what the first measurement brings | It waits for all visible nodes | A fit of a part of the diagram is wrong. A node that never gets a size holds back the fit and `initialized`. |
| 51 | A node without a size counts as inside every area | It overlaps nothing | It covers no area. |
| 52 | With an explicit list of nodes, a child is compared at its relative position | At its position in the flow | The relative one is wrong. |
| 53 | Switching `fitView` off and on fits again | It does not | `fitView` is about the start; `fitView()` fits at any time. |

### Rendering and the DOM

| # | Upstream | Here | Why |
|---|---|---|---|
| 54 | A new size the browser reports is applied at once | About a frame later; `flush()` measures at once. An element that is new is measured before it is painted, as upstream | Everything that is due in a frame is measured together. |
| 55 | A hidden node loses its handles | It keeps the last ones | They are not drawn, and it is measured again when it shows. |
| 56 | A hidden edge renders nothing | It leaves an empty `<svg>` | The element of the edge is there in any case. |
| 57 | (Svelte Flow) an `<EdgeLabel>` without `x` and `y` is at 0 | In the middle of its edge | That is where a label is wanted. |
| 58 | `className`, `style` and other attributes of an edge label, a node toolbar or an edge toolbar go to the box | They stay on the element of the component, which is not displayed; a class goes on an element inside | Angular cannot hand the attributes of a component on to an element it renders elsewhere. |
| 59 | A click on a toolbar inside a custom node is also a click on the node | It is not | The DOM resolves the pointer; React's events bubble through a portal. |
| 60 | The class of a background is on its `svg` | On `<wl-background>`, which the `svg` fills | `class` and `style` of the application then apply to it. |
| 61 | A negative shift of the pattern is written as `translate(--5,0)` | `translate(5,0)` | The browser rejects upstream's. |
| 62 | The fit button is always enabled | Disabled while there are no nodes | It would do nothing. |
| 63 | The controls are a `div` with a name | The element has `role="group"` | Without a role it may not have a name. |
| 64 | The minimap uses `geometricPrecision` outside Chrome | Always `crispEdges` | The server does not know the browser. |
| 65 | An `ariaLabel` of `null` on the minimap falls back to the message | It gives no title | There is a way to leave the title out. |
| 66 | The attribution asks, in `data-message` and in the console, for a subscription to hide it | Neither | The subscription is for their library. |

### Accessibility

| # | Upstream | Here | Why |
|---|---|---|---|
| 67 | A node without `ariaLabel`, the flow and the box around the selected nodes have no name; "Edge from a to b", the role descriptions and the name of the attribution are English | A node is named by a `data.label` that is text, else by its id; every name comes from the message table | WCAG 4.1.2 and 3.1.2. |
| 68 | After a deletion with the keyboard the focus is on the page | On the next node or edge, or the flow | WCAG 2.4.3. After a click it is as upstream. |
| 69 | Only a move with the arrow keys is announced | Also what was selected with the focus in the flow, connected and deleted, and the zoom after a button of the controls | WCAG 4.1.3. |
| 70 | The lock button does not say its state | `aria-pressed`, true while the flow is interactive | WCAG 4.1.2. |
| 71 | The minimap is for the pointer | A `pannable` one takes the focus and the arrow keys move the view | WCAG 2.1.1. |
| 72 | A node that is outside the view and gets the focus from the keyboard is centred, an edge is not | An edge as well | WCAG 2.4.11. |
| 73 | A `duration` animates the viewport, and animated edges run, whatever the system asks | With `prefers-reduced-motion: reduce` the viewport is there at once, and the dashes stand still | WCAG 2.2.2 and 2.3.3. |
| 74 | Attribution `#999`; selected edge in dark mode `#727272`; the focus looks like the selection | `#707070` and `#a0a0a0`; `#8a8a8a`; an outline and a wider edge for the focus of the keyboard; stronger lines with `prefers-contrast: more` | WCAG 1.4.3, 1.4.1, 2.4.7, 1.4.11. |

### Taken over from later versions

The pin stays where it is. These points follow a later version of React Flow, because they are faults at the pin or because a change after 1.0 would break applications.

| # | Upstream at the pin | Here | From |
|---|---|---|---|
| 75 | `node.a11yDescription.default` has the text for a flow without the keyboard, `node.a11yDescription.keyboardDisabled` the one with it | Each key has the text its name says. What is read out is the same | 13.1.0 |
| 76 | A handle with `isConnectableEnd={false}` loses the class `connectionindicator` when a connection of two clicks starts at it, and the other handles keep it by `isConnectableStart` | The handle that was clicked keeps it, the others have it when a connection may end at them | 13.1.0 |
| 77 | A drag that comes back to its handle starts a connection of two clicks | It starts none. With `connectionDragThreshold` 0 a press that does not move still does, which 13.1.0 has lost | 13.1.0 |
| 78 | A modifier whose release the page did not hear stays held until the window loses the focus | It comes up with the next key, or with a press of the mouse or a turn of the wheel in a flow, that says so. A finger and a pen say nothing reliable | 13.1.0 |
| 79 | The first release after a match forgets all keys | A combination ends when one of its own keys comes up, and the modifiers that are still down count for the next one: `Control+z` twice without releasing Control, `Shift` while another key comes and goes | 13.1.0 |
| 80 | The text of the attribution can be selected | It cannot | 13.1.0 |

## Consequences

- The table of deviations in `public-api.md` and the migration guide can point here.
- A new deviation gets a row here or a decision of its own. It does not stay in a report.
- Points 26 and 49 are the ones an application moving from React Flow is most likely to notice.

## Alternatives considered

- **Leave them in the reports.** Reports are not rewritten, so nobody can tell which still hold.
- **Match upstream in all of them.** Several would copy a fault (23, 33, 34, 47, 51, 52, 61); others need what Angular cannot see (4, 5, 36).
