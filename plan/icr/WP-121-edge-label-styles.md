# WP-121: rules for `.angular-flow__edge-label` in the stylesheets of the kit

Status: done
Requested by: agent-121 on 2026-12-23
Blocks: nothing. `<wl-edge-label>` works; without the rules it has no background, colour or font size of its own.

## Need

`<wl-edge-label>` is the `EdgeLabel` of Svelte Flow. Its look comes from the stylesheets of the Svelte package, and ours are derived from the React package, which has no such component. So the class has no rule, and `--xy-edge-label-background-color` and `--xy-edge-label-color` do not reach the label.

## Smallest change that would work

The rules of `packages/svelte/src/lib/styles/{base,style}.css` at the pinned commit, inside `@layer xyflow`. In `packages/core/styles/base.css`:

```css
.angular-flow__edge-label {
  text-align: center;
  position: absolute;
}
```

In `packages/core/styles/style.css` and `xy-theme.css`:

```css
.angular-flow__edge-label {
  text-align: center;
  position: absolute;
  padding: 2px;
  font-size: 10px;
  color: var(--xy-edge-label-color, var(--xy-edge-label-color-default));
  background: var(--xy-edge-label-background-color, var(--xy-edge-label-background-color-default));
}
```

`tools/styles/check-drift.mjs` compares with the React stylesheets and would report the selector as `added`, so it needs to allow this one.

## Alternatives considered

- Inline styles in the component: an application could no longer override them with a class.
- Do nothing: a label is drawn on top of the line of its edge with nothing between them.

## Meanwhile

The component writes the class, and inline only what it cannot work without: `position: absolute`, `pointer-events: all`, the transform, the size, and `background: transparent` when it is transparent.

## Outcome

Accepted 2026-12-23 as proposed. The drift check lists the selector in `OWN`; any other addition is still reported.

Done, checked in the review of WP-310: see `packages/core/styles/base.css`.
