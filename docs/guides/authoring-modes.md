# The two authoring modes

You can give the flow arrays, or you can write the nodes and edges in your template. Both run on the same runtime: options, gestures, commands and inject functions are the same.

## Which one

| Choose | When |
|---|---|
| Data: `<wire-loom [nodes]>` | The diagram is a document: users add and delete elements, you save and load it, there are many elements. You want the look and behaviour of React Flow. |
| Declarative: `wlFlow`, `wlNode`, `wlEdge` | The diagram is part of your page: each node is a component with its own inputs, the set of nodes follows your state, and the design is yours. |

The two can be mixed in one flow. One id has one source; a duplicate is reported.

## Data

See [Getting started](/guides/getting-started). The built-in node types, the CSS classes `angular-flow__*`, the controls and the minimap come with the kit.

## Declarative

Your signals hold the state. `wlNode` takes `[id]`, `[(position)]`, `[(selected)]` and the fields of a node as inputs. `wlEdge` gives you the path through `exportAs`, and you draw it. Data types such as `Node`, `Edge` and `Connection` come from `@wireloom/primitives` too. Without `tabindex` the keyboard does not reach a headless node.

::sample declarative-board.ts

To show a node that is already in the flow, from an array for example, use `wlNodeView` with `[id]` only.

::example declarative-basic
