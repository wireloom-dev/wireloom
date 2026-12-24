# ADR-0014: One input pipeline per flow, with pluggable gestures

Status: Accepted, confirmed by [ADR-0024](0024-pan-zoom-math.md) (WP-015) and [ADR-0025](0025-input-rules.md) (WP-016) · Date: 2026-12-23

## Context

In xyflow every behaviour brings its own event handling ([engine internals](../research/xyflow-engine-internals.md)):

- d3-zoom listens on the pane for wheel, mouse, touch and double click, and is steered through a filter function that xyflow rebuilds whenever an option changes.
- d3-drag is instantiated once per node and once for the selection rectangle.
- The connection logic adds `mousemove`, `mouseup`, `touchmove` and `touchend` listeners to the document for the duration of a drag.
- The resizer and the minimap bring further d3 instances; the marquee, clicks and keys are handled separately by each framework package.

Because these do not know of each other, their conflicts are settled by special cases spread over the code: a connection in progress disables pinch zoom, an active marquee pauses zooming, nodes are marked `nopan` but the middle button may still pan on them, a right-button pan re-emits the context menu itself, a click after a drag is swallowed by a temporary capture listener on `window`. Mouse and touch are parallel code paths. Opt-out areas are found by class name with `closest()`. New gestures (a lasso, drag-to-create, waypoint editing) cannot be added without re-implementing the pane.

## Decision

**One pipeline.** Each flow has an `InputPipeline` service. In the browser, after first render, it attaches one fixed set of native listeners to the flow's root element: Pointer Events (mouse, touch and pen are one code path), `wheel` (non-passive), `click`, `dblclick`, `contextmenu`. While a gesture is active it uses pointer capture instead of document listeners. Key state comes from one shared, reference-counted keyboard source per document. The number of listeners does not grow with the number of nodes. There is one listener beside it: `wlFlow` has a `(click)` of Angular, because event replay repeats a click from before the hydration for Angular's own listeners only. It hands that click to `InputPipeline.replay()`, which ignores every other one.

**Typed samples.** Native events become `PointerSample`, `WheelSample` and `KeySample` values: pointer id and kind, buttons, modifiers, time stamp, the position in client, container and flow coordinates, and the resolved **target**.

**Targets come from a registry, not from selectors.** Directives register their element with the flow's `ElementRegistry` (`wlNode`, `wlHandle`, `wlEdge`, `wlPane`, `wlDragHandle`, resize controls). Resolving an event walks from its target up to the flow root and yields the innermost part, the node or edge it belongs to, and the **interaction boundaries** crossed on the way: `wlNoDrag`, `wlNoPan`, `wlNoWheel`, `wlNoKey`. The class names xyflow uses for the same purpose (`nodrag`, `nopan`, `nowheel`, `nokey`, configurable) are honoured as boundaries too, so markup written for xyflow keeps working.

**Gestures are plugins.** A gesture implements `FlowGesture` and is registered through dependency injection (`provideFlowGesture()`, or `withGestures()` in `provideWireloom()`), at application, route, component or flow level:

- `recognize(sample, context)` returns nothing, an immediate claim, or a pending claim with a threshold (a distance in client pixels or a duration);
- the **arbiter** gives each pointer to at most one gesture, by priority; pending claims compete until one crosses its threshold; a pointer released before any threshold is a click;
- a claim comes with a session (`move`, `end`, `cancel`) that owns the pointer until it ends;
- each gesture declares which others may run alongside it (wheel zoom during a node drag: yes; anything during a marquee: no).

The built-in gestures are registered the same way and can be replaced or removed: pane pan, wheel zoom and wheel pan, pinch, double-click zoom, node drag, selection drag, marquee, connect, click-connect, reconnect, resize, minimap pan and zoom.

**The math is in the kernel.** A session translates samples into calls on a pure interaction session of the kernel (drag, connect, select, resize, pan-zoom) and applies what it returns as a transaction or a viewport write. Sessions take geometry and options as values and return changes; they never see an element or an event.

**The active gesture is state.** `InteractionState` exposes which gesture is active as a signal. "Dragging", "connecting", "selecting" and "panning" are derived from it; the flags xyflow passes between behaviours disappear.

**Input is applied when it arrives.** A sample updates signals synchronously in its handler; Angular's scheduler batches the rendering. Only work that is driven by time (viewport transitions, auto-pan, the end of a wheel gesture, long press) uses the `FlowClock`, which has a browser, a server and a manual test implementation.

**Options are read, not pushed.** A gesture reads the option signals it needs when a sample arrives. Changing `[panOnDrag]` rebinds nothing.

## Consequences

- Mouse, touch and pen behave the same by construction, and conflicts between gestures are decided in one place by declared rules.
- Interaction logic is tested twice, cheaply: kernel sessions with plain values, and gestures with synthetic samples and a manual clock. Only a thin layer needs a real browser.
- Plugins can add gestures and replace built-in ones without touching the library.
- We take on what d3-zoom and d3-drag did for free: wheel deltas that differ per browser and device, trackpad pinch, touch-action and text-selection suppression, pointer capture quirks, focus and click sequencing. The two spikes looked for these before the contract was frozen, and the differential oracle compares the results with d3's.
- Handle hit testing no longer asks the DOM what is under the pointer; it asks the handle registry and the spatial index. The answers are those of upstream when handles overlap, except that an element covering a handle no longer hides it.

## Settled by the spike

Pan and zoom agree with d3-zoom on 19 recorded gestures within 1.6e-12 px in three engines. A pointer is captured when a session starts, not on `pointerdown`; claims carry their own click; the target is resolved lazily; input handling at 10k nodes takes well under a millisecond per sample; the transform of the viewport is written in the handler. Physical trackpads, wheels and touch screens were not at hand: WP-103 measures them. Rules: [ADR-0024](0024-pan-zoom-math.md) and [ADR-0025](0025-input-rules.md).

## Alternatives considered

- **Keep d3-zoom and d3-drag behind our own interfaces.** Proven feel, but mouse and touch stay separate paths, state stays duplicated on the element, gestures stay closed, and the dependency [ADR-0011](0011-angular-native-engine.md) removes comes back.
- **Listeners per element through Angular host bindings.** Idiomatic and simple, but thousands of listeners, no arbitration, and no place for a plugin to add a gesture.
- **A gesture library** (Hammer-style). Another dependency, and none models the node, handle and boundary concepts a flow needs.
