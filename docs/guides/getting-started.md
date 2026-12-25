# Getting started

Put a flow on the screen: nodes you can drag, edges between them, and handles you can connect.

Wireloom needs Angular 22.2 or a later 22. It works without zone.js.

## Install

The packages are not published yet. When they are, install the kit; it brings the two layers below it.

```sh
pnpm add @wireloom/core
```

`ng add @wireloom/core` does the same, adds the stylesheet and, if you ask, writes a first flow. `ng generate @wireloom/core:node` and `:edge`, `:flow` and `:gesture` write a starting point for each.

Import the stylesheet once, in the global styles of the application.

```css
@import '@wireloom/core/styles/style.css';
```

## Write the first flow

`<wire-loom>` fills its parent, so give the parent a height. With `[(nodes)]` and `[(edges)]` the flow writes every change back to your signals. A new connection becomes an edge without a handler.

::sample first-flow.ts

## A live one

This is an example of the examples application, running in this page. It keeps its own nodes and edges and changes them through [`injectFlow()`](/reference/core#injectFlow).

::example basic

## Next

- [Core concepts](/guides/core-concepts): what a node, an edge, a handle and the viewport are.
- [The two authoring modes](/guides/authoring-modes): data in arrays, or nodes in your template.
- [Custom nodes](/guides/custom-nodes).
