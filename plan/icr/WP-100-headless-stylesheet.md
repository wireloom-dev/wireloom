# WP-100: the fixture applications load the stylesheet of the headless flow

Status: done
Requested by: agent-100 on 2026-12-23
Blocks: `pnpm verify` of WP-100. `e2e/ssr/hydration.spec.ts › the empty flows hydrate in place and print nothing` fails until this is made; nothing else does.

## Need

`apps/ssr-fixture` shows a `<wire-loom>` and a headless `<div wlFlow id="headless">`, and imports `@wireloom/core/styles/style.css` only. The rules of `.wl-flow`, `.wl-pane` and `.wl-viewport` are in `@wireloom/primitives/styles/primitives.css`, so the headless flow has `position: static` and its layers are laid out against the page.

US-100-10 asks for a report of "a flow without the stylesheet". WP-100 makes it in development, and it finds this one:

```
[Wireloom] 013: It seems that you haven't loaded the styles. …
```

## Smallest change that would work

`apps/ssr-fixture/src/styles.css`:

```css
@import '@wireloom/core/styles/style.css';
@import '@wireloom/primitives/styles/primitives.css';
```

The same line in `apps/examples/src/styles.css`, which has a headless flow at `/empty` too. That build is a production build, so it says nothing.

Tried without touching the fixture: the development server of the fixture, with `primitives.css` appended to its stylesheet by the browser. Both flows are then `position: relative`, and the console has only the two lines of Angular.

Nice to have, `packages/kernel/src/lib/model/errors.ts`: the message of 013 names the stylesheets of the kit only. An application with a headless flow needs "or '@wireloom/primitives/styles/primitives.css' for a headless flow".

## Alternatives considered

- **Do nothing.** The hydration test stays red.
- **Check the kit only.** A headless flow without its stylesheet is as broken, and nobody would say so.
- **Allow the warning in the test.** Hides a fault of the fixture.

## Meanwhile

The check stays as it is, and the report of WP-100 lists the failing gate.

## Outcome

Accepted 2026-12-23 with two changes.

- The headless stylesheet comes **before** the one of the kit. The elements of the kit carry `wl-handle` and the other headless classes as well; loaded last, `.wl-handle { pointer-events: all }` would beat `.angular-flow__handle { pointer-events: none }`.
- `apps/examples` stays as it is: its pages are compared with upstream and load what an application of the kit loads.

The message of 013 names the headless stylesheet too.

Closed 2026-12-24 (WP-310). `apps/ssr-fixture/src/styles.css` imports both in this order, and the message of 013 names the headless stylesheet. Nothing to add to `apps/examples/src/styles.css`: the stylesheet of the kit does not contain the headless rules, the example pages with a headless flow import `primitives.css` themselves (`examples/declarative/declarative.css`), and `/empty` stays as it is for the reason above.
