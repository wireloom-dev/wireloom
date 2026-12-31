# Diagrams in agent answers with A2UI

With [A2UI](https://a2ui.org), an agent answers with components instead of text. `flowCatalog()` gives the Angular renderer of A2UI a catalog with a `Flow` component, so an answer can hold a diagram. The agent describes it as data, updates it as data, and hears what the user does with it.

::example a2ui-answer

## Set it up

Install the renderer. These packages are needed only with this plugin. The renderer wants Angular 22.2.3 or later:

```sh
npm install @a2ui/angular@0.20 @a2ui/web_core@0.19 @a2ui/markdown-it zod@3
```

Give the renderer the catalog. It has all components of the basic catalog as well:

::sample plugins/a2ui/providers.ts

`nodeTypes` and `edgeTypes` are what an agent may use, written as for the flow itself. Here is the node of the sample:

::sample plugins/a2ui/task-node.ts

Hand every message of the agent to the renderer, and show the surface:

::sample plugins/a2ui/answer.ts

The agent has to know the catalog. Tell it the `id`, and put `catalog.instructions` into its prompt; they say what `Flow` takes, and name your types and limits. `catalog.toJson()` is the schema of all components. Use an `id` of your own when you add types, because an agent may know a catalog by its id.

## What an agent sends

The messages are those of A2UI. This one shows a diagram:

```json
{
  "version": "1.0",
  "createSurface": {
    "surfaceId": "plan",
    "catalogId": "https://example.com/catalogs/plans/v1",
    "components": [
      {
        "id": "root",
        "component": "Flow",
        "nodes": { "@path": "/nodes" },
        "edges": { "@path": "/edges" },
        "onNodeClick": { "event": { "name": "explain" } }
      }
    ],
    "dataModel": { "nodes": {}, "edges": {} }
  }
}
```

`nodes` and `edges` are the diagram. Each is a list, or an object by id:

```json
{
  "nodes": {
    "order": { "label": "Order" },
    "pack": { "label": "Pack" }
  },
  "edges": {
    "order-pack": { "source": "order", "target": "pack", "label": "paid" }
  }
}
```

An object by id is the better choice for a diagram that changes: `/nodes/pack/label` stays the path of that label, whatever is added or removed before it.

::example a2ui-stream

An update of the data model writes only the nodes and edges it is about. What the user has selected or moved stays.

| Node | Holds |
|---|---|
| `id` | the id, needed in a list |
| `label` | the text, shown as text |
| `x`, `y` | the top left corner; leave both out and the node is laid out |
| `width`, `height` | the size, if it is not up to the content |
| `type` | a node type of your application |
| `sourcePosition`, `targetPosition` | the side its edges start and end at: `top`, `right`, `bottom` or `left` |
| `style` | colours, borders, fonts and the like, as [an agent may set them](/guides/agents) |
| `slot` | the id of a component of the surface, shown inside the node |
| `data` | values for a node type of your application |

| Edge | Holds |
|---|---|
| `source`, `target` | the ids of the nodes |
| `id` | the id; without one the edge is named after its ends |
| `label`, `animated` | the text, and whether the line moves |
| `type` | `default`, `straight`, `step`, `smoothstep`, `simplebezier`, or an edge type of your application |
| `style`, `labelStyle`, `labelBgStyle`, `labelShowBg` | the looks of the line and of its label |
| `labelBgPadding`, `labelBgBorderRadius`, `pathOptions` | the shape of the background and of the line |
| `markerStart`, `markerEnd` | the arrow heads, such as `{ "type": "arrow", "color": "teal" }`; `"markerEnd": null` for a line without one |
| `sourceHandle`, `targetHandle` | a handle of a node type of your application |

The component takes these properties besides them:

| Property | Does |
|---|---|
| `positions` | places by node id, stronger than `x` and `y`; bound to the data model, it is written when the user moves a node |
| `selected` | the ids of the selected nodes; bound, it is written when the user selects |
| `direction` | `TB` (the default), `LR`, `BT` or `RL` |
| `fitView` | `false` keeps the view where it is; otherwise the whole diagram is in view until the user moves the view |
| `interactive` | `false` stops moving, selecting and connecting |

An agent cannot nest nodes, and it cannot set class names without [`access: 'full'`](/guides/agents#full-access). The user cannot delete: the diagram is the agent's.

## Components inside a node

::example a2ui-cards

A node with a `slot` shows a component of the surface: a card, a form, a status. The component has to be among the `children` of the `Flow`, and in the catalog of the surface. Otherwise the node shows its label.

## Layout

Nodes without a place are laid out in layers along the edges, at once and on the server as well, and again when the browser has measured them. What the agent or the user has placed stays, and the others go around it. A new label moves nothing, unless its node grows a lot; a new node or edge does.

The built-in layout is small and draws no edge around a node. For large diagrams pass an engine of [`@wireloom/layout`](/guides/plugins-layout):

::sample plugins/a2ui/with-layout.ts

## What the agent hears

The agent hears only what it asks for, with one action for each of these properties:

| Action | Sent | Adds to the context |
|---|---|---|
| `onNodeClick` | the user clicks a node | `nodeId` |
| `onConnect` | the user connects two nodes | `source`, `target`, and `sourceHandle`, `targetHandle` when there are any |
| `onSelectionChange` | the selection has changed and the user is done | `nodeIds`, `edgeIds` |
| `onNodeMove` | a drag has ended, or the arrow keys have been let go | `nodes`, each with `id`, `x` and `y` |

What the agent has written into the context itself stays. Bound values are written before the action goes out. An action can name a function of the catalog instead of an event, such as `openUrl` of the basic catalog. Then the function runs, and nothing is sent.

Without `onConnect` the user cannot connect. A connection is shown at once, and stays until the agent next changes `edges`: they are the agent's, so it says whether the edge is one.

A click needs a pointer. Somebody at the keyboard selects a node with `Enter` or `Space`, so an agent that wants to hear of a chosen node should ask for `onSelectionChange`.

## Safety

What an agent sends is untrusted, and is checked before anything is drawn:

- **Texts are texts.** Nothing of the agent becomes HTML, a selector or a class name.
- **An address opens only when the user acts.** The basic catalog has `openUrl`, so an agent can open an address of its choice when the user clicks, as with any button of A2UI.
- **Types are the ones you register.** Any other name draws the default node or edge.
- **A style loads nothing and covers nothing,** unless you give `flowCatalog()` `access: 'full'`. Then an agent sets [what a developer sets](/guides/agents#full-access), still without code. Addresses, positions and the like are left out of it and reported; the node or edge is drawn without them.
- **A wrong node or edge is left out,** and so is an edge to a node that is not there. The agent gets one error that names them.
- **A diagram has a limit,** 500 nodes and 1000 edges unless `limits` says otherwise. Beyond it nothing is drawn; the user sees a message and the agent gets it as an error.

A node type of your own gets `data` as the agent sent it. Check it there as you would check any input, above all before you use a value as an address.

## Looks

The flow is 400 pixels high. Set another height with a CSS variable:

```css
a2ui-surface {
  --wl-a2ui-flow-height: 60vh;
}
```

The wheel scrolls the page and does not zoom, because the diagram is one part of an answer. Pinching zooms.

## On the server

A flow is rendered on the server and hydrates, with its nodes laid out by estimated sizes. The components of the basic catalog are custom elements, which the renderer of A2UI cannot create on the server. So a node with a `slot` shows its label there, and the component once the page runs. A surface whose outermost component is one of the basic catalog, such as a `Column` around the `Flow`, is empty until then, and the renderer reports an error on the server.
