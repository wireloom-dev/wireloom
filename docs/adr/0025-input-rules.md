# ADR-0025: Input pipeline and gesture arbitration: the rules

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-016, confirms and corrects [ADR-0014](0014-input-pipeline-and-gestures.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- **A gesture is a class, made once per flow in the flow's injection context.** It injects the state it needs, so `GestureContext` has only `pointers` and `running`. The remark below that a gesture is created above the flow and cannot inject flow services no longer holds.
- **Registrations across injector levels** are read by one function for all extension points, `injectExtensions(token)`, from the outside in. There is no `GestureSet`.
- **Priorities** are the constant `gesturePriorities`, so a gesture of an application can be placed between two built-in ones: pinch 60, reconnect 55, resize 52, connect 50, marquee 40, click-connect 35, selection drag 32, node drag 30, minimap pan 20, pane pan 10, minimap zoom 5, wheel pan 2, wheel zoom 1, double-click zoom 0.
- `doubleClick` is a hook of its own, like `wheel`. `cancel()` undoes the gesture; `yield()` ends it and keeps what it did.
- **`withGestures()` has the last word.** A gesture that a component of the library adds while it lives does not take a name the application has replaced or removed.
- **Key scope** is the option `keyScope`: `document` (default) or `element`. With the default every flow of a page hears a key press, as upstream; US-107-07 was corrected accordingly.
- **Keys have one source for the whole page**, `KeyEvents` in `utils/` of the primitives, written by WP-001. `InputPipeline.onKey` applies the key scope of its flow; `injectKeyPress()` uses the source directly, because it works without a flow.
- **Focus** is heard by the pipeline too (`onFocus`), with one listener for all nodes and edges.
- The proof of concept in `spikes/016-input-pipeline` is not the contract; `packages/primitives/src/lib/types/gestures.ts` and `samples.ts` are.

## Context

ADR-0014 is provisional until this spike shows that one Pointer Events pipeline and one arbiter can serve pane pan,
node drag, marquee, connect, click-connect, pinch, wheel and a third-party lasso.

## Decision

ADR-0014 stands. WP-001 and WP-104 adopt these corrections and additions.

1. **Capture a pointer when its session starts, not at `pointerdown`.** A capture retargets the `click`, so early
   capture breaks every button inside a node. A pending claim is captured on `pointerleave` so a flick is not lost.
2. **Resolve the target at `pointerdown` and lazily afterwards.** `composedPath()` exists only during dispatch.
   Under capture `event.target` is the root, so a connection finds handles by geometry (below), never by target.
3. **No `preventDefault` on `pointerdown`** (it blocks focus of inputs and nodes), except for a claimed middle button
   (autoscroll). Text selection and browser panning are stopped by `user-select: none` and `touch-action: none`.
4. **A claim has an optional `start` and an optional `click`.** Pending claims compete; the highest priority whose
   threshold is crossed wins; on release the highest priority pending claim with `click` wins. Click-connect, node
   selection and the pane click are claims like any other. A claim must not have a larger distance threshold than a
   claim it outranks, or the lower one starts first.
5. **Coexistence has two lists.** `alongside` (may run beside me) and `yieldsTo` (may take my pointer). Pane pan and
   node drag yield to `pinch`; connect and marquee yield to nothing. An ended-by-takeover session gets `yield()`.
6. **Upstream special cases are data** (`input/rules.ts`): ordered admission tables `PAN_RULES`, `MARQUEE_RULES`,
   `NODE_DRAG_RULES`, each rule with an id, plus the arbitration rules.
7. **An input inside a node drags the node unless it has `nodrag`** (upstream parity). Its click still focuses it.
8. **Container coordinates are divided by the scale of transformed ancestors** (`rect.width / offsetWidth`). Upstream
   does not do this and drags at the wrong speed under `scale()`: this is a deliberate deviation. Rotation and skew
   are not supported.
9. **Nested flows:** the innermost flow takes a bubbling event and outer flows ignore it (a `WeakSet` of events).
10. **Handles are hit-tested from geometry**: the topmost handle under the pointer, else the closest within
    `connectionRadius`, else of equal distances the opposite type. This is upstream `getClosestHandle` with
    `elementFromPoint` replaced; an element that covers a handle no longer hides it.
11. **Keys.** Default scope `document`, as upstream: one `keydown`/`keyup`/`blur` set per document, reference counted.
    Every flow on the page receives a key press, so Delete removes the selection of each. Opt-in scope `element`:
    only the flow that contains the focus reacts; the flow root is focusable (`tabindex="-1"`).
12. **The viewport transform is also written in the handler.** Yes. Without it, a style read right after a move was stale 6 of 50 times
    in WebKit (0 in Chromium and Firefox); with it, 0 of 50 in all three.
15. **Read the root rect once per gesture** (at `pointerdown`; the wheel reads it each time). Reading layout after a
    style write cost 8 to 10 ms per sample at 10k nodes in Firefox and WebKit; cached, under 0.02 ms.
16. **`preventDefault` a delete key that deleted something.** Backspace navigates back in headless WebKit.
13. **Gesture providers across injector levels** need a holder that walks the hierarchy (`GestureSet`), because Angular
    multi providers do not merge between injectors. A gesture with an existing name replaces it.
14. **Time** (long press, auto-pan) goes through `FlowClock`; `ManualClock` and the sample driver run gesture tests
    without a browser.

## Contracts for WP-001

`spikes/016-input-pipeline/input/types.ts` is the text to copy. In short:

```ts
interface InputPipeline { attach(root: HTMLElement): () => void }

interface ElementRegistry {
  register(element: Element, part: PartRef | { kind: 'boundary'; boundary: Boundary }): () => void;
  resolve(path: readonly EventTarget[], root: Element): Target;
}

interface FlowGesture {
  readonly name: string;
  readonly priority: number;
  readonly alongside: readonly string[] | '*';
  readonly yieldsTo?: readonly string[];
  recognize?(sample: PointerSample, context: GestureContext): GestureClaim | null;
  wheel?(sample: WheelSample, context: GestureContext): boolean;
}
interface GestureClaim {
  readonly threshold?: { distance?: number; duration?: number }; // absent: immediate
  readonly adopt?: readonly number[];                            // further pointers (pinch)
  start?(sample: PointerSample): GestureSession;
  click?(sample: PointerSample): unknown;
}
interface GestureSession { move(s): void; end(s): void; cancel(): void; yield?(): void }

interface InteractionState {
  readonly active: Signal<readonly string[]>;
  readonly pointerDown: Signal<boolean>;
  readonly dragging: Signal<boolean>;
  readonly connecting: Signal<boolean>;
  readonly selecting: Signal<boolean>;
  readonly panning: Signal<boolean>; // never true for touch
}
```

`GestureContext` carries the flow, the clock, the pointers that are down and the running gestures: a gesture is
created by DI above the flow and cannot inject flow services.

Priorities used: pinch 60, connect 50, lasso 45, marquee 40, click-connect 35, node and selection drag 30,
pane pan 10, wheel 1, pane click 0.

## Measured

Windows 11, Playwright 1.65, headless, development build, 10 000 DOM nodes, synthetic events, one run.

| ms | Chromium | Firefox | WebKit |
|---|---|---|---|
| `pointerdown` + `pointerup` on a node (rect, resolve, recognize, click) | 0.42 | 0.46 | 0.85 |
| pan sample (handler: one signal write and the style write) | 0.012 | 0.016 | 0.018 |
| node drag sample (handler: map over 10k nodes, one signal write) | 0.49 | 0.40 | 0.30 |
| pan sample including change detection and a frame (median) | 49 | 66 | 107 |

Input handling is not the limit; rendering is. The spike renders every node in one view, so a viewport write checks
all of them: WP-001 should keep the viewport transform out of the view that iterates the nodes.

## Not settled here

Wheel, pinch feel and double-click zoom belong to WP-015; `Wheel` and `Pinch` in the spike are placeholders.
Trackpads, real pen hardware and real touch screens were not available.
