# WP-310 review: deliberate deviations from upstream behaviour

Basis for the sign-off of US-310-04. Section A and B have a decision; section C does not, and each line of it needs an
ADR, a row in an ADR or a repair before the sign-off.

## A. The table in `docs/architecture/public-api.md` ("Deviations from upstream")

| Deviation | Decision |
|---|---|
| `onError` is `(flowError)` | **table only** |
| Callbacks with several arguments are outputs with one object | **table only** |
| `(nodeChanges)` carries the changeset, `(nodesChange)` the new array | **table only** |
| Four explicit state modes instead of inferred control | ADR-0006 |
| `edgesReconnectable` is `false` by default | **table only** |
| No implicit batching of programmatic writes | ADR-0015 |
| The new edge is added in two-way, one-way and default mode, never in controlled mode | **table only** |
| Every marquee starts from an empty selection | **table only** (ADR-0030 refers to it) |
| A cancelled marquee ends and restores the selection | **table only** |
| A resize with `expandParent` or `resizeDirection` moves no other node | ADR-0027 |
| Change interceptors instead of change middlewares | **table only** |
| No store object: `injectFlowRuntime()` and contracts | **table only** |
| The pan to a focused node uses the absolute position | **table only** (ADR-0030 refers to it) |
| Nodes always take pointer events; the class `inactive` is never written | **table only** |
| The `index` of an `add` change is honoured | **table only** |
| Keys may be scoped to the flow element (`keyScope`), the default is upstream's | ADR-0025 |
| Order, number and time of some events, first step of an auto-pan | ADR-0030 |

## B. Other decisions

| Deviation | Decision |
|---|---|
| Drag without threshold and `resizeStart` are told with the first movement | ADR-0030, 1 and 2 |
| A press that became a connection is no click | ADR-0030, 3 |
| Movements by the program tell `moveStart`; one that changes nothing tells nothing | ADR-0030, 4 and 5 |
| A drag on the minimap is one movement by the user | ADR-0030, 6 |
| `moveEnd` is told when the movement ends, without a timer | ADR-0030, 7 |
| Hover events follow the pointer; a finger does not hover | ADR-0030, 8 and 9; ADR-0025, 1 |
| Each finger of a pinch moves the viewport by itself | ADR-0030, 10 |
| Escape on an unselected element does nothing; arrow keys that move nothing write nothing | ADR-0030, 11 and 12 |
| `elevateNodesOnSelect` counts at once | ADR-0030, 13 |
| Auto-pan: stops at an extent, first step in the next frame, the node stays under the pointer | ADR-0030, 14 to 16 |
| While resized, the bound array has the size given, not the measured one | ADR-0030, 17 |
| `selectionChange` once, after the render; the start corner of a marquee stays on the canvas | ADR-0030, 18 and 19 |
| Right click on a node opens its menu only; a marquee is not lost to a native drag | ADR-0030, 20 and 21 |
| `nodeDoubleClick` is told when the double click zooms; `clickConnectEnd` comes after `paneClick` | ADR-0030, 22 and 23 |
| `updateNode` asks for `update` or `data`, not `replace`; `fitView()` begins at once | ADR-0030, 24 and 25 |
| A pinch leaves no connection behind; a finger drags a node while another is down | ADR-0030, 26 and 27 |
| A press on a resize control that changes nothing is silent in `(nodeChanges)` | ADR-0029 |
| A coordinate of 0 counts; a parent grows around the real rectangle; an excluded axis does not move | ADR-0027 |
| The array of the application follows once per frame while live; controlled writes compose as small changes | ADR-0021 |
| A template of a type runs again with the component it is written in | ADR-0028 |
| `(selectionChange)` of a render waits for the next one | ADR-0031 |
| Container coordinates are divided by the scale of the ancestors; rotation is not supported | ADR-0025, 8 |
| `@defer (hydrate …)` between the flow and a portal is unsupported | ADR-0020 |
| An input inside a node drags it (as upstream, listed because US-111-04 says otherwise) | ADR-0025, 7 |

## C. Recorded in a report only: no ADR and no row in the table

Taken from the "Deviations" sections of the reports of waves 0 to 4, without those that a later package closed. Not
re-verified in the code. Where the number is followed by a line, it is the line of `plan/reports/WP-<number>.md`.

Behaviour an application can see:

| Report | Deviation |
|---|---|
| WP-006:49 | Error messages 001, 013 and 014 name Wireloom's parts; no help links |
| WP-006:51 | `label` is `string \| number`, `domAttributes` a flat record |
| WP-021:71 | An unknown node in `calculateNodePosition` is error 012, not a TypeError |
| WP-024:70 | `getClosestHandle` treats a missing handle id and `null` as the same |
| WP-027:65, :66 | A start handle with `connectable: false` is declined; the first pointer up ends a connection |
| WP-028:65 | Deselected elements are listed before selected ones in the changes |
| WP-030:62 | A finger is declined while a mouse is pressed, and the other way round |
| WP-101:103 | `changeParent` refuses a parent inside the node |
| WP-102:82 | A missing node of an edge is reported as `missing-node` |
| WP-105:65, :68 | Measurement is one frame later; hidden nodes keep their handles |
| WP-107:75-77, :79 | Case beside a modifier, release by `code`, modifier flags of the event, no chord behind `nokey` |
| WP-110:86 | `domAttributes` leaves out more attributes |
| WP-110:87 | All dragged nodes have the class `dragging` |
| WP-111:99, :100 | A pinch ends a drag with a stop event; two fingers on two nodes ignore the multi-selection key |
| WP-120:83 | A hidden edge leaves an empty `<svg>` |
| WP-121:63, :64 | An edge label without `x` and `y` sits in the middle; `class` stays on the host |
| WP-125:77, :79 | Duplicate handles are reported; `(connect)` fires when a handle changes its id |
| WP-130:92, :95 | Two clicks ask both handles; with `connectionDragThreshold` 0 a click on a handle starts a drag |
| WP-130:94 | `connection.cancel` ends a click connection with `(clickConnectEnd)` |
| WP-131:67, :68, :70 | A placed anchor works without `edgesReconnectable`; an edge keeps its id on a clash; both validators are asked |
| WP-140:96 | No `(selectionChange)` for a flow that starts without a selection |
| WP-150:104 | Arrow keys move with no modifier or Shift only |
| WP-160:67-72 | `fitView()` answers `false` without nodes; first fit waits for all visible nodes; an unsized node overlaps nothing; no second fit when `fitView` is switched on again |
| WP-180:59 | The attribution has no `data-message` and no console warning (decision D2 is open) |
| WP-190:100, :102 | `ids()` in order of arrival; a cancelled resize cannot restore an `undefined` width |
| WP-195:87 | `graph.addEdges` does not emit `(connect)` |
| WP-201:60, :61 | The classes of the background are on the host, not the `svg`; a negative shift is written validly |
| WP-202:61, :62 | The fit button is disabled without nodes; the controls have `role="group"` |
| WP-203:70 | `shape-rendering` is always `crispEdges` |
| WP-203:73, :74 | `[ariaLabel]="null"` gives no title; the wheel over a minimap that cannot zoom scrolls the page |
| WP-204:73 | A resize ends and restores when its control is removed |
| WP-205:61, :62 | `class` and `style` stay on the toolbar host; a click on a toolbar is no click on the node |
| WP-206:58 | The same for the edge toolbar |

From `plan/PARITY.md` (see `parity.md`): no slot before the built-in controls (a gap, not a decision), no
`updateConnection`, no `reset`, `isConnectable` as a guard.
