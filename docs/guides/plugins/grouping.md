# Groups, expand and collapse

`wlGrouping` on the flow puts nodes into groups and collapses what you do not want to see: a group with everything in it, or all that follows a node along the edges.

::sample plugins/grouping/editor.ts

::example grouping-expand-collapse

## Buttons, commands and menus

| What | Command | In a component inside the flow |
|---|---|---|
| Put nodes into a new group | `group.create` | `injectGrouping().create()` |
| Remove a group, keep its children | `group.dissolve` | `injectGrouping().dissolve()` |
| Collapse | `group.collapse` | `injectGrouping().collapse()` |
| Expand | `group.expand` | `injectGrouping().expand()` |
| Collapse or expand one node | | `injectGrouping().toggle(id)` |

In the template, `#grouping="wlGrouping"` gives you the same methods. Each acts on the selected nodes, or on the ones you name: `collapse({ nodes: ['team'] })`. Hidden nodes are left alone. `canCreate`, `canDissolve`, `canCollapse`, `canExpand` and `isCollapsed(id)` follow the state, so you can use them in a template.

The commands have no keys. Bind some with `withKeymap()`, as above.

Each action is one step for [undo](/guides/plugins-history).

| Input | Does |
|---|---|
| `groupType` | The node type of a group, `'group'` by default. Give a list if you have several; new groups get the first. |
| `groupPadding` | The space between a new group and its nodes, 20 by default. |
| `groupOnDrop` | `false` keeps a dragged node in the parent it has. |
| `collapsedSize` | The size of a collapsed group, 150 by 40 by default. `null` leaves it as it is. |
| `collapsedType` | The type a collapsed node of the type `group` gets, `'default'` by default. |

Put `wlGrouping` on `<wl-flow-provider>` where there is one, or on the flow inside of it.

## Groups

A group is a node, and its children have its id as `parentId`. `create()` puts the group around the nodes, inside the innermost parent they share. `dissolve()` gives the children to the parent of the group and deletes the group with the edges that end at the group itself. `beforeDelete` is asked, and a group with `deletable: false` stays. No node moves on the screen.

**Dragging.** A node belongs to the group its middle is dropped on, and leaves the group it is dropped outside of. That is part of the drag, so one undo takes back both.

- Of nested groups the innermost one takes the node. A group that is collapsed or smaller than the node takes none.
- A node with `extent: 'parent'` or `expandParent` stays with its parent. When its group is dissolved it loses both.
- A child of a node that is not a group stays with it.
- The arrow keys move a node and never change its parent.
- `nodeDragStop` reports the node as it was dragged. Its new parent is in the state right after.

## What collapsing hides

`collapse()` hides the children of a node. For a node without children it hides everything you can reach from it along the direction of the edges, with the children of those nodes. Choose with `by: 'children'` or `by: 'edges'`. The parents of the node are never hidden this way.

An edge from a hidden node to a visible one is shown at the collapsed node, at its first handle. Expanding puts everything back as it was: positions, sizes, handles, and what you had hidden yourself. If you have moved a node that hides what follows it, that comes along when you expand it.

| Situation | What happens |
|---|---|
| Both ends of an edge are inside | The edge is hidden, so there are no loops at the collapsed node. |
| An edge between two collapsed groups | It goes from group to group. Several edges stay several. |
| A collapsed group inside of another one | Expanding the outer one shows the inner one, still collapsed. |
| You delete a collapsed group | Its children go with it, as with an open one. |
| You delete a node that hides what follows it | The hidden nodes come back. Only the edges of the deleted node go. |
| A hidden node is deleted | Its edges go too, wherever they are shown. |
| A node or an edge is added inside | It is hidden, or shown at the collapsed node, at once. |
| The user connects to the collapsed node, or moves an end of an edge | That end belongs to the node the user chose, also after expanding. |
| You copy a collapsed group | The copy is a collapsed group of its own. |
| You copy a node that hides what follows it | Copies contain only selected nodes and their children, so the copy hides nothing. |
| You run an automatic [layout](/guides/plugins-layout) | It places the collapsed group as one node. What is inside a group keeps its place in it. With `auto: true`, collapsing and expanding start a layout themselves, so the other nodes move. |

## Your own group component

The built-in type `group` shows no label and has no handles, so no edge could end at it. While it is collapsed it is therefore shown as `default`. A component of your own needs handles for the same reason:

::sample plugins/grouping/section-node.ts

Register it as `section` and set `groupType="section"`. If you replace the type `group` itself, also set `[collapsedType]="null"`.

## Where the state is kept

What is collapsed is a part of your nodes and edges, under the key `wlGrouping` of their `data`. So it is saved with them, and a file you load shows the same nodes collapsed. No code of yours has to do anything for it.

- **Leave the key alone.** Do not use `wlGrouping` for anything else, and keep it when you write `data`. `updateNodeData()` keeps it. If you replace the `data` of a collapsed node completely, the node counts as open, with the size and the type it had while it was collapsed.
- Fields next to it are yours. An expanded diagram has no trace of the key.
- To show a hidden node, expand what hides it. While it is hidden, `hidden: false` has no effect.
- A renderer or an export that does not know this plugin draws what you see: hidden nodes have `hidden: true`, and edges have the ends they are shown at. To get the real ends, expand first.

If you write nodes to your own signal instead of calling the flow, the plugin does not see it. It hides and connects them with the next change of the structure that goes through the flow.

**Nodes in a template** (`wlNode`) get their parent, their `data` and whether they are hidden from the template, so the plugin cannot change them. It leaves them alone: they are not part of a new group, they are not collapsed or dissolved, and dropping one on a group does not change its parent. Nodes of your array can be dropped on a group from a template.

## Controlled flows

A flow with `controlled` gives you all changes, those of the plugin included. The one thing changes cannot say is that a node has to come later in the array than its parent. `parentsFirst()` sees to it:

::sample plugins/grouping/controlled.ts

The methods return what they have proposed there, because your application decides later.

## Agents

An [agent](/guides/agents) can call the four commands. `group.dissolve` deletes a node, so it is marked as consequential and goes through the confirmation you have set up. A node that is hidden inside a collapsed one can be used in these commands only after the outer one is expanded.

## On the server

A collapsed group is rendered collapsed, from the data alone. The buttons work after hydration.
