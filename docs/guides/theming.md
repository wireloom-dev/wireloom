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

## In a shadow root

The components of the kit have no shadow root, so one stylesheet and your own styles reach all of them. To keep a flow apart from the styles of the page, put it in a component of yours with `ViewEncapsulation.ShadowDom`.

::sample shadow-flow.ts

- **Load the stylesheet in that component.** One in the styles of the page, where `ng add` puts it, does not reach into a shadow root. The styles of your nodes belong there too.
- **Raise the budget.** The stylesheet is larger than the 8 kB a new application allows the styles of a component. Set `maximumError` of the budget `anyComponentStyle` in `angular.json` to `24kB`, and `maximumWarning` with it.
- **The `--xy-*` properties of the page still work**, because custom properties are inherited.
- **`data-theme` and the class `dark` do not**, unless they are on an element in the same shadow root. Use `[forceColorMode]` instead. The colour scheme of the system is followed as always.
- **The flow is not hydrated.** Angular leaves out components with a shadow root. The flow of the server is seen first, and the browser then draws it again.
- **The plugins work there too.** This editor has eight of them in one shadow root:

::example shadow-root-editor
