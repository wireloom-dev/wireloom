# WP-311: the guide does not say where a hydrate block goes in a flow

Status: done
Requested by: agent-311 on 2026-12-24
Blocks: nothing

## Need

A part of a flow can wait in a `@defer (hydrate …)` block, which `e2e/ssr/parts.spec.ts` now checks for each component.
Around a toolbar or a label such a block does not hydrate, and Angular's error does not say what to do. The guide is
where a reader looks for it, and it belongs to WP-320.

## Smallest change that would work

A section in `docs/guides/ssr-and-hydration.md`, before the last paragraph:

> ## Hydrate a part later
>
> A flow, or a part of it, can wait in a `@defer (hydrate …)` block. The HTML of the server stays until the block hydrates, and with `hydrate on interaction` the click that hydrates it is handled too.
>
> | What waits | Where the block goes |
> |---|---|
> | A whole flow | around the flow |
> | `<wl-background>`, `<wl-controls>`, `<wl-minimap>` | around the component, inside the flow |
> | `<wl-node-resizer>` | around it, inside your node |
> | The content of `<wl-node-toolbar>`, `<wl-edge-toolbar>`, an edge label or a viewport portal | **inside** the component |
>
> A toolbar of your node thus has the block around its buttons. A block around a toolbar or a label, but inside the flow, is not supported: the content goes away, and Angular reports an error (NG0502) when the block hydrates.

`pnpm examples:generate`, which reads the guides, accepted it.

And in the same section, after the table:

> With several flows on a page, give each an `id` when one of them waits: `<wire-loom id="orders">`. Otherwise the
> browser numbers them in the order in which they hydrate, and one may show the background or the markers of another.

## Alternatives considered

Only the comments of the components, which are changed already: they are not found by who plans a page.

## Meanwhile

The comments of `WlPortal` and of both toolbars say it.

## Outcome

Done. The section also says that the click which hydrates a minimap of its own does nothing else.
