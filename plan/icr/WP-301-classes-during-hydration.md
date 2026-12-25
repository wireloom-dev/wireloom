# WP-301: panels jump to a corner and a dark flow is light for a moment during hydration

Status: done
Requested by: agent-301 on 2026-12-24
Blocks: US-301-02 (no layout shift) on `/components` and `/headless-components`; US-311-01

## Need

While Angular creates a view it writes the static classes of each element again, also onto an element it hydrates, and
so removes the classes that come from a binding. They return with the first update. On a routed page the two are not in
the same task, so the browser paints in between. Seen in the frames: controls, minimaps and panels are in the top left
corner for one frame, and a flow with `forceColorMode="dark"` has light nodes, handles and buttons for one frame.

`withEnabledBlockingInitialNavigation()` would avoid it, but Angular refuses that together with hydration (NG05001).

## Smallest change that would work

No static class where the sides come from a binding. `packages/core/src/lib/panel/panel.ts`:

```ts
host: { '[class]': "'angular-flow__panel ' + sides()" },
```

`packages/core/controls/controls.ts` and `packages/core/minimap/minimap.ts`: remove `class` from `host`, and

```ts
'[class]': "'angular-flow__panel angular-flow__controls ' + sides()",
'[class]': "'angular-flow__panel angular-flow__minimap ' + sides()",
```

`packages/core/src/lib/flow/wireloom.ts`, where `wl-flow` has to stay a static class. A style is not taken away:

```ts
'[style.color-scheme]': 'colorMode() || null',
```

Tried and reverted: no element is seen in two places or colours any more, and the tests of the kit pass. What is
left: a panel to which the application adds a static class of its own still jumps, because then there is one to write.

## Alternatives considered

- The position as an inline style: it would win over the stylesheet of an application.
- Wait for Angular: worth a report by the owner; the static classes of a hydrated element are there already.

## Meanwhile

`e2e/ssr/known-findings.ts` lists each element and the classes it loses.

## Outcome

Accepted 2026-12-24, as proposed.

Done, checked in the review of WP-310: see `packages/core/src/lib/panel/panel.ts`.
