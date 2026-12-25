# WP-411: names of the grouping plugin

Status: done
Requested by: agent-411 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary has the four commands `group.*`, but not the names the plugin exports, nor the key it reserves in `data`.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `WlGrouping`, `[wlGrouping]`, `#x="wlGrouping"` | The directive that gives a flow groups and collapsing. Inputs `groupType`, `groupPadding`, `groupOnDrop`, `collapsedSize`, `collapsedType`. |
| `injectGrouping()`, `FlowGrouping` | `create`, `dissolve`, `collapse`, `expand`, `toggle`, `isCollapsed`, `canCreate`, `canDissolve`, `canCollapse`, `canExpand`. |
| `CreateGroupOptions`, `GroupTargets`, `CollapseOptions` | What an operation is about: the nodes, the data of a new group, and whether `by: 'children'` or `by: 'edges'` is hidden. |
| `parentsFirst` | The nodes with each parent before its children, for a `controlled` application. |
| `data.wlGrouping` | The reserved key under which a node and an edge keep what is collapsed. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet. `parentsFirst` could also move to the kernel, because `clipboard` and any application that changes parents in a `controlled` flow need the same.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-grouping.api.md`.

## Outcome

Accepted as proposed. The names are in the glossary. `parentsFirst` stays in the plugin until a second one needs it.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
