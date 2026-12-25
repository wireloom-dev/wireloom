# WP-419: names of the A2UI plugin

Status: done
Requested by: agent-419 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary has `flowCatalog(options)`, and not the types its options are made of.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `FlowCatalogOptions` | What the application decides about the catalog of an A2UI agent: `id`, `components`, `instructions`, and what `FlowSettings` has. |
| `FlowSettings` | What it decides about the flows: `nodeTypes`, `edgeTypes`, `limits`, `layout`, `ariaLabelConfig`. |
| `AgentGraphLimits` | The most `nodes` and `edges` an agent may send for one flow. |
| `FlowLayoutEngine`, `FlowLayoutGraph`, `FlowLayoutNode`, `FlowLayoutResult`, `FlowDirection` | What lays out the nodes an agent gives no place, as structural types: every `LayoutEngine` of `@wireloom/layout` fits, and the plugin needs no import of that package. |

## Alternatives considered

Moving the layout contract into the kernel, so that both packages name the same types. That touches three packages for five types, and the compiler checks the structural copy in the example `a2ui-cards`, which passes an engine of `@wireloom/layout`.

## Meanwhile

The names are in use on the branch.

## Outcome

The names are in the glossary, beside `flowCatalog(options)`.
