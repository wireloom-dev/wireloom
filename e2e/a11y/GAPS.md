# Gaps against WCAG 2.2 AA

For what the library renders, as of WP-303 (2026-12-24). The work list of WP-313.

**Evidence** is either a spec of this directory or "manual": read from the sources and the stylesheet, or computed
from the colours of the theme, and not tested. `G` numbers are the ones of `known-findings.ts`.

No axe rule is switched off.

## Criteria

| Criterion | Level | Result | Evidence or gap |
|---|---|---|---|
| 1.1.1 Non-text content | A | met | the minimap has a title, the buttons of the controls a label: `names.spec.ts` |
| 1.3.1 Info and relationships | A | partly | roles and descriptions are there (`scan.spec.ts`); G17 |
| 1.3.2 Meaningful sequence | A | partly | G16 |
| 1.3.4, 1.3.5 Orientation, input purpose | AA | met | manual: nothing is locked to an orientation, no inputs |
| 1.4.1 Use of colour | A | partly | G18 |
| 1.4.3 Contrast (minimum) | AA | not met | `scan.spec.ts`: G1, G14 |
| 1.4.4, 1.4.12 Resize text, text spacing | AA | not checked | |
| 1.4.10 Reflow | AA | met | manual: the canvas is two-dimensional content, which the criterion excepts |
| 1.4.11 Non-text contrast | AA | not met | manual: G19 |
| 1.4.13 Content on hover or focus | AA | met | manual: the library shows nothing on hover but the title of the browser |
| 2.1.1 Keyboard | A | not met | `walkthroughs.spec.ts`: G11, G20 |
| 2.1.2 No keyboard trap | A | met | `walkthroughs.spec.ts`: the focus order ends outside of the flow |
| 2.1.4 Character key shortcuts | A | met | manual: the default keys are Backspace, Enter, Space, Escape, arrows and modifiers |
| 2.2.2 Pause, stop, hide | A | met | `motion.spec.ts`: nothing runs for ever with reduced motion |
| 2.3.1 Three flashes | A | met | manual: nothing flashes |
| 2.4.3 Focus order | A | partly | `walkthroughs.spec.ts`: G12, G16 |
| 2.4.7 Focus visible | AA | met | `walkthroughs.spec.ts` |
| 2.4.11 Focus not obscured (minimum) | AA | not checked | G21 |
| 2.5.1 Pointer gestures | A | met | manual: a pinch has the wheel and the buttons beside it |
| 2.5.2 Pointer cancellation | A | not checked | |
| 2.5.3 Label in name | A | met | manual: the buttons show icons |
| 2.5.7 Dragging movements | AA | not met | manual: G22 |
| 2.5.8 Target size (minimum) | AA | not met | manual: G23 |
| 3.1.2 Language of parts | AA | partly | G7: English words in a translated page |
| 3.2.1, 3.2.2 On focus, on input | A | met | a node that gets the focus outside of the view is centred, which changes no context |
| 4.1.2 Name, role, value | A | not met | `names.spec.ts`: G4, G5, G6, G7, G8 |
| 4.1.3 Status messages | AA | partly | `walkthroughs.spec.ts`: moves are announced; G24 |

2.3.3 (animation from interactions, AAA) is not in scope and is noted as G10. Criteria about media, forms, errors,
authentication and page structure do not concern what a library of diagrams renders.

## Gaps

| Gap | Element | Criterion | What is wrong | Proposed fix, or why the library cannot |
|---|---|---|---|---|
| G1 | attribution link | 1.4.3 | #999999: 2.84:1 on white, 4.3:1 in dark mode | upstream's design; #707070 and #a0a0a0 would pass. `proOptions.hideAttribution` removes it |
| G2 | selected node, selected edge | 2.4.7 | the focus changes nothing | **closed**: an outline for the keyboard focus, a wider edge |
| G3 | node in forced colours | 2.4.7 | the box shadow is dropped and the outline is off | **closed** with G2 |
| G4 | node | 4.1.2 | a focusable `group` without a name, unless `ariaLabel` is set | `plan/icr/WP-303-names-from-the-message-table.md` |
| G5 | flow, `role="application"` | 4.1.2 | no name | the same request |
| G6 | box around the selected nodes | 4.1.2 | takes the focus, has no role and no name | the same request |
| G7 | edge label, "xyflow attribution", `aria-roledescription` of nodes and edges | 4.1.2, 3.1.2 | English whatever the message table holds | the same request |
| G8 | `<wl-control-button>` with a command and no `ariaLabel` | 4.1.2, 3.1.2 | named after the title of the command, which is English | the application passes `ariaLabel`; or a message per command (contract change) |
| G9 | animated edge, animated connection line | 2.2.2 | runs for ever, also with reduced motion | **closed**: the dashes stand still |
| G10 | viewport transitions with a `duration` | 2.3.3 (AAA) | animated with reduced motion | `plan/icr/WP-303-reduced-motion.md`, second part |
| G11 | minimap with `pannable`, `zoomable`, clicks | 2.1.1 | no key does anything on it; it is not in the tab order | the controls zoom and fit; a keyboard pan of the viewport would close this and G20 |
| G12 | after a delete | 2.4.3 | the focus falls to the page | focus the next node or the flow after `selection.delete` |
| G13 | `measurement-race` example | 1.4.3 | black text in a panel on a dark page | the example's: it needs `color-scheme` on its page |
| G14 | native buttons of an application in a toolbar or panel, WebKit, dark | 1.4.3 | 1.81:1, light text of the flow on a light button | the example's; a theme rule `button { color: ButtonText }` inside the flow would spare applications this |
| G15 | edge label, Firefox, dark | none | a false finding of axe: SVG text is painted with `fill` | nothing to fix: #f8f8f8 on #141414 is 17:1 |
| G16 | node toolbar | 2.4.3, 1.3.2 | its buttons come after all nodes, not after its node | render it beside its node in the tab order, or move the focus into it with a key |
| G17 | edge | 1.3.1 | named "Edge from a to b" by ids, not by the labels of the nodes | a message that is given both labels |
| G18 | selected edge in dark mode | 1.4.1 | told apart by colour only: #727272 against #3e3e3e is 2.2:1 | a wider stroke for a selected edge |
| G19 | edge paths; minimap nodes; dark node border | 1.4.11 | edge #b1b1b7 on white 2.15:1, #3e3e3e on #141414 1.72:1; minimap node 1.3:1; node border in dark mode 1.67:1 | upstream's design; a contrast theme |
| G20 | handles (connect, reconnect), resize controls, pane (pan, selection box) | 2.1.1 | pointer only | commands exist for some (`plan` WP-195); keys for them are a feature of their own |
| G21 | focused node under the minimap or controls; focused edge outside of the view | 2.4.11 | only a node wholly outside of the view is brought into it | pan when the focused element is covered or is an edge outside |
| G22 | node drag, resize, reconnect, pane drag | 2.5.7 | no way with single clicks (connect has `connectOnClick`) | buttons or a click-to-move mode; the application can add buttons that run `selection.move` |
| G23 | handles (6 px), resize controls (5 px), reconnect areas (20 px) | 2.5.8 | below 24 by 24 | a larger hit area that does not change the look |
| G24 | delete, select, connect, zoom | 4.1.3 | not announced | messages for them through `FlowAnnouncer` |

## What the suite does not see

- Three pages of the upstream suite (`nodes/data-updates`, `nodes/intersection-origin`, `viewport/transitions`) and
  `nodes/connection-updates` have custom nodes that ask for what is not built yet (WP-170) and stay empty. Their
  content is scanned when it is.
- No screen reader was run.
- WebKit has no forced colours, so its third mode is the light one again.
- "The focus can be seen" means that more than eight pixels change, not that the change is strong enough.
