# Core concepts

## The parts

| Part | What it is |
|---|---|
| Node | An object with `id`, `position` and `data`. Its `type` picks how it is drawn. |
| Edge | An object with `id`, `source` and `target`, which are node ids. |
| Handle | A place on a node where an edge starts or ends. A node with several handles of one kind gives each an `id`. |
| Viewport | `{ x, y, zoom }`: which part of the canvas is on the screen. |
| Flow coordinates | Where nodes are. They do not change when you pan or zoom. |
| Screen coordinates | Where the pointer is. `screenToFlowPosition()` turns them into flow coordinates. |

## The layers

| Package | Use it for |
|---|---|
| `@wireloom/core` | The kit: `<wire-loom>`, controls, minimap, built-in node and edge types. |
| `@wireloom/primitives` | The runtime and headless directives, for a diagram in your own markup. |
| `@wireloom/kernel` | Geometry and graph functions in plain TypeScript. The kit re-exports them. |

## Change the flow

Ask for the flow instance with [`injectFlow()`](/reference/core#injectFlow) inside the flow. A component that holds the flow in its own template adds `provideFlow()` to its providers first.

Objects are not changed in place. Replace them, or call a method such as `updateNodeData`. Every change goes through a transaction, so the next line reads the new state, on the server too. `transact()` groups several calls.

::sample rename-nodes.ts

## Read the flow

The inject functions return signals. `injectNodesData()` returns only the data of the nodes you name, so it does not notify when a node moves. See [the composition API](/guides/composition-api).

::example insert-step
