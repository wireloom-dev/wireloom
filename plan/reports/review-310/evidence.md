# WP-310 review: evidence for stories whose report is out of date

`stories.md` lists stories whose gap was closed after their report was written. The old reports stay as they were.
This file says where the proof is today. Each test named here was opened and read. Test names are quoted or shortened;
"notes" means the story now says in its own text what was decided.

Short paths: `P/` is `packages/primitives/src/lib/`, `K/` is `packages/kernel/src/lib/`, `C/` is `packages/core/`.

## Closed since the report

| Story | What was open | Proof today |
|---|---|---|
| US-002-05 | No component styles, no behaviour from the DOM | `tools/styles/styles.test.mjs` "are the only styles"; `tools/lint/rules.test.mjs` "a component with emulated encapsulation"; `P/diagnostics/start-diagnostics.browser.spec.ts` for the missing stylesheet |
| US-022-05 | Merged and coalesced transactions | `K/changes/transaction.spec.ts` "groups changes"; `K/changes/changes.properties.spec.ts` "a merged transaction does...", "a coalesced transaction does..." (criterion 4 of the story states the order exception) |
| US-024-05 | Handle under the pointer | `K/interaction/connect/connect.spec.ts` "prefers the handle under the pointer to a closer one" |
| US-100-01 | Two flows share nothing | `P/scope/flow-scope.spec.ts` "shares no state with another flow on the page", "gives a component beside the flow the same instance", "is taken by the next flow under a provider" |
| US-100-03 | One transaction per write | `P/state/nodes/default-nodes-state.spec.ts` "writes through the instance"; `P/state/edges/default-edges-state.spec.ts` "a write is one transaction by the api" |
| US-100-10 | A test for every error code | 001 `P/api/conformance.spec.ts`; 003 `C/src/lib/nodes/custom-types.spec.ts`; 004 and 013 `P/diagnostics/start-diagnostics.browser.spec.ts`; 006, 007, 011 `K/edges/edges.spec.ts`; 008 `default-edges-state.spec.ts`; 009 `C/src/lib/edges/edges.spec.ts`; 010 `C/src/lib/handle/handle.spec.ts`; 012 and the codes of our own `default-nodes-state.spec.ts` and `P/declarative/declarative.spec.ts`; 014 `K/model/model.spec.ts`; 015 `P/drag/drag.spec.ts`. 002 cannot occur here; 016 is raised nowhere |
| US-100-11 | Server | `P/scope/flow-scope.spec.ts` "attaches and schedules nothing of its own on the server", "is there on the server"; `P/api/conformance.spec.ts` "on the server" |
| US-101-08 | Writes through the instance | `default-nodes-state.spec.ts` "can be read on the next line", "takes an array or a function"; `P/api/create-instance.spec.ts` "reads and writes nodes" |
| US-102-06 | Connections of a node and a handle | `P/state/edges/inject-edges.spec.ts` "shows connections and tells when one is added or removed", "uses the node it is called in"; `create-instance.spec.ts` "finds the connections of a node and of a handle" |
| US-102-07 | Writes and reads of edges | `default-edges-state.spec.ts` "a write"; `inject-edges.spec.ts` "follow one edge, another one, or all"; `create-instance.spec.ts` "reads and writes edges" |
| US-103-14 | Viewport without a pane, the kit's classes | `P/viewport/wl-viewport.browser.spec.ts` "wlViewport in a browser"; `C/src/lib/viewport/viewport.spec.ts` "is wlViewport with the class names of upstream" |
| US-104-02 | Headless rules for touch and selection | `tools/styles/styles.test.mjs` "builds a working headless canvas from primitives.css alone" |
| US-104-09 | A gesture that is cut short | `P/input/default-input-pipeline.browser.spec.ts` "a gesture that is cut short" |
| US-104-10 | Shadow root, frame, nesting, transforms | the same file, "in every place" and the CSS transform cases |
| US-106-01 | Nodes and edges in view | `P/spatial/default-spatial-service.spec.ts` "nodes in view"; `P/spatial/spatial-in-a-flow.spec.ts` "renders what is in view, and everything without the option" |
| US-106-03 | Queries of the index | `default-spatial-service.spec.ts`; `P/spatial/linear-reference.spec.ts` |
| US-106-05 | Cost of a change | `default-spatial-service.spec.ts` "get one new entry for a node that is dragged", "work out the line of one edge"; `linear-reference.spec.ts` |
| US-125-01 | A handle on any element | `P/handle/wl-handle.browser.spec.ts` "is measured with its node"; `P/connection/connection.browser.spec.ts` drag and click on a plain page and in a shadow root |
| US-125-03 | Handles that come and move | `wl-handle.browser.spec.ts` "has its node, and no other one, measured once"; `C/src/lib/handle/handle.browser.spec.ts` "keep their edges when others come and go"; `e2e/examples/nodes.spec.ts` "moving-handles" |
| US-125-06 | Edges of hidden nodes, both hidden | `handle.browser.spec.ts` "recover their handles": it now waits for no edge path while both nodes are hidden |
| US-130-03 | What may be connected | `P/connection/connection.spec.ts` "a handle that starts nothing", "a handle that ends nothing"; `e2e/parity/passing/WP-130.txt` |
| US-130-05 | Click to connect | `connection.spec.ts` "connect two handles", "are given up by a click on the pane", "do nothing with connectOnClick off"; `WP-130.txt` |
| US-130-10 | End and cancel of a connection | `connection.spec.ts` "adds nothing when it ends elsewhere", "ends when the pointer is taken away", "ends a dragged connection"; `e2e/parity/passing/WP-140.txt` |
| US-140-10 | Selection changes are told | `P/selection/selection.spec.ts` "tells of nodes that are selected from the start", "is heard by injectOnSelectionChange" |
| US-150-03 | Deleting tells in the order of React Flow | `P/deletion/deletion.spec.ts` "deletes by id or by object", "tells only what there is to tell", "is what the key runs" |
| US-160-04 | The viewport functions of the instance | `create-instance.spec.ts` "moves the viewport and answers with promises", "fits the nodes"; `P/fit-view/commands.spec.ts` |
| US-160-05 | Intersections | `create-instance.spec.ts` "finds the nodes something overlaps"; `P/intersections/default-node-intersections.spec.ts`; the two differences are ADR-0033, 51 and 52 |
| US-170-02 | One instance around the flow | `C/src/lib/flow/instance.spec.ts` "is one instance for the component around `<wire-loom>`, its reference, (init) and a panel" |
| US-170-04 | Every inject function, everywhere | `P/api/conformance.spec.ts` "every inject function"; `instance.spec.ts` for a panel |
| US-190-01 | A flow as a template | `P/declarative/declarative.spec.ts` "has the nodes at their positions", "forgets what goes with its directive"; `declarative.browser.spec.ts` "is on the page before the application runs" |
| US-196-06 | A question the agent stops waiting for | `P/tools/flow-tools.spec.ts` "was given up while somebody was asked"; `apps/examples` agents pages spec "the question goes when the agent does not wait any more" |
| US-196-07 | The browser API is kept in one place | the rules in `tools/lint/config.mjs` and their bad fixtures in `tools/lint/rules.test.mjs` |
| US-202-03 | The page scan sees controls | `e2e/a11y/fixture/src/components.ts` has controls in both directions, `e2e/a11y/scan.spec.ts` scans that page; `C/controls/controls.browser.spec.ts` "can be reached with Tab" |
| US-205-01 | Node toolbar | `e2e/parity/passing/WP-140.txt` both node toolbar tests; `C/node-toolbar/node-toolbar.spec.ts` "is there while its node is selected and no other one is" |
| US-205-02 | Node toolbar, position and layers | the same ratchet; `node-toolbar.spec.ts` "is beside the node, one above its z-index", "is in the HTML"; `node-toolbar.browser.spec.ts` |
| US-205-03 | Transform as upstream | `K/toolbars/node/node.oracle.spec.ts` |
| US-207-02 | `delete()` with the real command | `packages/primitives/testing/harnesses.spec.ts` "deletes through the command of the library, a node with its edges" (added by this review) |
| US-207-06 | Harnesses from outside | `apps/examples/src/app/harnesses.spec.ts`, public entry points only |

## Open in `stories.md`, settled now

| Story | Proof or decision |
|---|---|
| US-000-04 | `tools/oracle/src/kernel-build.spec.ts` builds the kernel and runs it in plain Node (added) |
| US-013-01 | `e2e/ssr/hydration.spec.ts` of WP-301 replaces the spike. Linux stays open |
| US-017-04 | notes: the tokenizer was declined |
| US-101-06 | notes: ADR-0021 |
| US-105-03 | `P/viewport/viewport-size.spec.ts` "is the one of the width and height inputs of the flow" (added) |
| US-110-09 | notes: ADR-0028 |
| US-111-04 | notes: ADR-0025, point 7 |
| US-111-09 | notes: as upstream; `P/drag/drag.spec.ts` "that is taken back when the gesture is cancelled" |
| US-120-09 | `P/config/levels.spec.ts` route and one flow (added) |
| US-121-03 | `C/src/lib/portals/portals.spec.ts` "works from a custom node" (added) |
| US-150-07 | `P/a11y/a11y.spec.ts` "belong to a select / textarea / editable element inside of the node" (added) |
| US-150-08 | `a11y.spec.ts` "keep a node inside of its parent" (added) |
| US-150-11 | `levels.spec.ts` "a route gives its flows edge types, messages and agent tools" (added) |
| US-190-04 | `declarative.spec.ts` "another order of the list is the order on the page, with the same elements"; notes for `ids()` |
| US-195-01 | `levels.spec.ts`, route and one flow (added) |
| US-195-12 | notes: its own golden, `agent-tools/catalogue.snap.txt` |
| US-201-02 | notes: the pattern id has the format of upstream |
| US-203-06 | `C/minimap/minimap.spec.ts` "schedules nothing" (added) |

## Still open

US-000-01 (Linux, hosted CI), US-015-02 and US-015-03 (physical devices), US-026-05 (not comparable with upstream
1.0.1), US-102-05 (an edge that breaks again in the same way is not reported again), US-103-02 (wheel deltas of real
browsers and trackpads), US-180-03 (attribution, decision D2), US-190-10 (no earlier number to compare with).
