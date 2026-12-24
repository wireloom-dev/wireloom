# Theming

## Pick a stylesheet

| Import | What it gives |
|---|---|
| `@wireloom/core/styles/style.css` | The default theme. |
| `@wireloom/core/styles/base.css` | Structural rules and a minimal theme. |
| `@wireloom/core/styles/xy-theme.css` | The xyflow brand theme, with `--xy-theme-*` properties. |
| `@wireloom/primitives/styles/primitives.css` | Structural rules only, for a headless diagram. |

An application with both a kit flow and a headless flow imports `primitives.css` **before** the stylesheet of the kit.

## Restyle

- Every rule is in the cascade layer `xyflow`, so your styles win without a specificity fight.
- Set the `--xy-*` custom properties on the flow or on any ancestor of it.
- A theme written for React Flow ports by renaming the class prefix `react-flow` to `angular-flow`.
- `className` on a node or edge adds your class to it.
- Inside component styles, reach the elements of the flow with `::ng-deep`.

::sample branded-flow.ts

## Light and dark

The flow follows the colour scheme of the system. `data-theme="dark"`, or the class `dark`, on an ancestor forces the flows below it. `[forceColorMode]` does it for one flow.

With `provideCssVarNamespacing()`, write `--global--xy-…` in component styles and style bindings, or the property does not reach the flow.

::example color-mode
