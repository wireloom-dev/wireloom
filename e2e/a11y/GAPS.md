# Gaps against WCAG 2.2 AA

For what the library renders. Found by WP-303 and closed by WP-313 (2026-12-24): each gap is **fixed**, with the test
that proves it, or **out of scope**, with the reason and the place in `docs/guides/accessibility.md` that makes it the
task of the application. None is open. The numbers of deviations are the rows of
[ADR-0033](../../docs/adr/0033-deviations-from-upstream.md).

**Evidence** is a spec of this directory or of a package, or "manual": read from the sources and not tested. No axe rule
is switched off, and no finding is let pass.

## Criteria

| Criterion | Level | Result | Evidence, or what is left to the application |
|---|---|---|---|
| 1.1.1 Non-text content | A | met | `names.spec.ts` |
| 1.3.1 Info and relationships | A | met by the application | G17 |
| 1.3.2 Meaningful sequence | A | met by the application | G16 |
| 1.3.4, 1.3.5 Orientation, input purpose | AA | met | manual: nothing is locked to an orientation, no inputs |
| 1.4.1 Use of colour | A | met | `scan.spec.ts`: a selected edge has 3:1 to the others |
| 1.4.3 Contrast (minimum) | AA | met | `scan.spec.ts` |
| 1.4.4, 1.4.12 Resize text, text spacing | AA | not checked | |
| 1.4.10 Reflow | AA | met | manual: the canvas is two-dimensional content, which the criterion excepts |
| 1.4.11 Non-text contrast | AA | met with `prefers-contrast: more`; else by the application | G19 |
| 1.4.13 Content on hover or focus | AA | met | manual: the library shows nothing on hover but the title of the browser |
| 2.1.1 Keyboard | A | met, except to connect, reconnect and resize | `walkthroughs.spec.ts`; G20 |
| 2.1.2 No keyboard trap | A | met | `walkthroughs.spec.ts`: the focus order ends outside of the flow |
| 2.1.4 Character key shortcuts | A | met | manual: the default keys are Backspace, Enter, Space, Escape, arrows and modifiers |
| 2.2.2 Pause, stop, hide | A | met | `motion.spec.ts` |
| 2.3.1 Three flashes | A | met | manual: nothing flashes |
| 2.4.3 Focus order | A | met, except the node toolbar | `walkthroughs.spec.ts`; G16 |
| 2.4.7 Focus visible | AA | met | `walkthroughs.spec.ts` |
| 2.4.11 Focus not obscured (minimum) | AA | met outside of the view; under a panel by the application | `walkthroughs.spec.ts`; G21 |
| 2.5.1 Pointer gestures | A | met | manual: a pinch has the wheel and the buttons beside it |
| 2.5.2 Pointer cancellation | A | not checked | |
| 2.5.3 Label in name | A | met | manual: the buttons show icons |
| 2.5.7 Dragging movements | AA | met by the application | G22 |
| 2.5.8 Target size (minimum) | AA | met by the application | G23 |
| 3.1.2 Language of parts | AA | met | `names.spec.ts`; not on the canvas renderer, `plan/icr/WP-313-names-on-the-canvas.md` |
| 3.2.1, 3.2.2 On focus, on input | A | met | what gets the focus outside of the view is centred, which changes no context |
| 4.1.2 Name, role, value | A | met | `names.spec.ts` |
| 4.1.3 Status messages | AA | met | `walkthroughs.spec.ts` |

2.3.3 (animation from interactions, AAA) is met by `motion.spec.ts`. Criteria about media, forms, errors, authentication
and page structure do not concern what a library of diagrams renders.

## Fixed

| Gap | Element | Criterion | What was wrong | Change | Test |
|---|---|---|---|---|---|
| G1 | attribution link | 1.4.3 | #999999: 2.84:1 on white, 4.3:1 in dark mode | #707070 and #a0a0a0 (row 74) | `scan.spec.ts` |
| G2 | selected node, selected edge | 2.4.7 | the focus changed nothing | an outline for the keyboard focus, a wider edge | `walkthroughs.spec.ts` |
| G3 | node in forced colours | 2.4.7 | the shadow is dropped and the outline was off | with G2 | `walkthroughs.spec.ts` |
| G4 | node | 4.1.2 | a focusable `group` without a name | `ariaLabel`, else `data.label`, else the message `node.ariaLabel` (row 67) | `names.spec.ts`, `node-wrapper.spec.ts` |
| G5 | flow | 4.1.2 | `role="application"` without a name | the message `flow.ariaLabel`; `aria-label` of the application wins | `names.spec.ts`, `wireloom.spec.ts` |
| G6 | box around the selected nodes | 4.1.2 | took the focus without a role and a name | a `group` with the message `selection.ariaLabel` | `names.spec.ts` |
| G7 | edge, attribution, role descriptions | 3.1.2 | English whatever the message table held | messages for all of them | `names.spec.ts` |
| G8 | `<wl-control-button>` with a command | 3.1.2 | named by the English title of the command | the message `command.<id>` comes first | `names.spec.ts`, `controls.spec.ts` |
| G9 | animated edge and connection line | 2.2.2 | ran for ever, also with reduced motion | the dashes stand still | `motion.spec.ts` |
| G10 | viewport transition with a `duration` | 2.3.3 | animated with reduced motion | it is there at once (row 73) | `motion.spec.ts` |
| G11 | minimap | 2.1.1 | no key did anything on it | with `pannable` it takes the focus and the arrow keys move the view (row 71). The controls zoom | `walkthroughs.spec.ts`, `minimap.browser.spec.ts` |
| G12 | after a deletion | 2.4.3 | the focus fell to the page | it goes to the next node or edge, or the flow (row 68) | `walkthroughs.spec.ts`, `follow-changes.spec.ts` |
| G13 | `measurement-race` example | 1.4.3 | black text in a panel on a dark page | the example follows the colour scheme | `scan.spec.ts` |
| G15 | edge label, Firefox, dark | none | a false finding of axe, which reads `color` where SVG is painted with `fill` | the theme sets both | `scan.spec.ts` |
| G18 | selected edge in dark mode | 1.4.1 | 2.2:1 to the others | #8a8a8a, 3.1:1 (row 74) | `scan.spec.ts` |
| G24 | deleting, selecting, connecting, zooming | 4.1.3 | not announced | messages for each (row 69) | `walkthroughs.spec.ts`, `follow-changes.spec.ts` |
| G25 | lock button | 4.1.2 | its state was not told; found by WP-313 | `aria-pressed` (row 70) | `walkthroughs.spec.ts`, `controls.spec.ts` |

## Out of scope: the task of the application

The guide has each under "What you do", and `guide.spec.ts` drives its sample `accessible-editor.ts`, which does them.

| Gap | Element | Criterion | Why the library does not |
|---|---|---|---|
| G14 | native buttons in a toolbar or panel, WebKit, dark | 1.4.3 | they are the application's, and a rule for every `button` in a flow would change what it draws in its nodes |
| G16 | node toolbar | 2.4.3, 1.3.2 | it has to be outside of the element that is scaled, as in React Flow, so it comes after the nodes; which key goes to it is a decision of the application |
| G17 | name of an edge | 1.3.1 | the library does not know what a node is called: `data` is the application's. Its message `edge.ariaLabel` gets the ids to look that up |
| G19 | edges, minimap nodes, dark node border | 1.4.11 | the look of React Flow, which the default theme keeps. With `prefers-contrast: more` they pass (`scan.spec.ts`), and `theming.md` has values for everybody |
| G20 | handles, reconnect areas, resize controls | 2.1.1 | which nodes to connect and which sizes make sense needs a form or a button, and the library does not know where. Moving the view has the minimap and `viewport.panBy` |
| G21 | node under a panel, the controls or the minimap | 2.4.11 | what is placed over the canvas, and where, is the application's. What is outside of the view is brought in, now also an edge (row 72, `walkthroughs.spec.ts`) |
| G22 | dragging a node, the view, a size, a connection | 2.5.7 | the commands are there, `selection.move` and `viewport.panBy`; the buttons are the application's |
| G23 | handles (6 px), resize controls (5 px), reconnect areas (20 px) | 2.5.8 | a larger area covers what is beside it, and how much room there is depends on the node |

## What the suite does not see

- No screen reader was run.
- WebKit has no forced colours, so its third mode is the light one again.
- "The focus can be seen" means that more than eight pixels change, not that the change is strong enough.
- The names of edges on the canvas renderer are English unless the edge has an `ariaLabel`.
