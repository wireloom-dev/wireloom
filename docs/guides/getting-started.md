# Getting started

Put a flow on the screen: nodes you can drag, edges between them, and handles you can connect.

Wireloom needs Angular 22.2 or a later 22. It works without zone.js.

## Install

A release candidate of 1.0.0 is on npm. Install the kit; it brings the two layers below it.

```sh
pnpm add @wireloom/core@next
```

Until 1.0.0 is out, every package needs the `@next`: without it npm installs an empty placeholder.

`ng add @wireloom/core@next` does the same, adds the stylesheet and, if you ask, writes a first flow. `ng generate @wireloom/core:node` and `:edge`, `:flow` and `:gesture` write a starting point for each.

Import the stylesheet once, in the global styles of the application.

```css
@import '@wireloom/core/styles/style.css';
```

## Write the first flow

`<wire-loom>` fills its parent, so give the parent a height. With `[(nodes)]` and `[(edges)]` the flow writes every change back to your signals. A new connection becomes an edge without a handler.

::sample first-flow.ts

## A live one

Two signals hold everything. The buttons write to them and the flow follows; drag a node or connect two, and the signals follow.

::example first-steps

## Next

- [Core concepts](/guides/core-concepts): what a node, an edge, a handle and the viewport are.
- [The two authoring modes](/guides/authoring-modes): data in arrays, or nodes in your template.
- [Custom nodes](/guides/custom-nodes).
