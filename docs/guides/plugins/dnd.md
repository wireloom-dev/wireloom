# Drag and drop from a palette

`wlNodeSource` makes a palette item of any element, and `wlDropZone` says where it can be let go. It runs on Pointer Events, so it works with a mouse, a finger and a pen, and Enter or Space adds the item without any of them.

::sample plugins/dnd/editor.ts

::example drag-and-drop

## The item

`wlNodeSource` takes a node type, or the node to make without its id and position: `type`, `data`, `width`, `height`, `style` and whatever else a node has. Each drop makes a new node with a new id, from `withIdFactory()` if you have set it. `data` is copied one level deep.

Use a `<button>` where you can. Any other element is given `tabindex="0"` and the role `button`. Its name for a screen reader is its content, so give an item that is only an icon an `aria-label`.

| Input | Does |
|---|---|
| `nodeSourcePreview` | A template for what follows the pointer. It gets the item as `let-item`, and `let-over="over"` says whether a release would add it. By default the label, or the type, in a box. |
| `nodeSourceTarget` | The only zone this item goes to, `#zone="wlDropZone"`. |
| `nodeSourceTouchAction` | The CSS `touch-action` of the item, `none` by default. |

**In a panel that scrolls**, set `nodeSourceTouchAction="pan-y"`. A finger that moves up or down then scrolls the panel, and one that moves to the side drags the item. With `none` the panel cannot be scrolled by its items.

The preview is above the page and clips at no panel. It is made at the true size of the flow under it: it scales with the zoom, and with `snapToGrid` it jumps along the grid.

A press becomes a drag after 4 pixels. **Escape**, a release outside of every zone, a release on a panel or the minimap, and a touch the browser takes over end the drag without a node. A tap or a click adds nothing.

## The zone

Put `wlDropZone` on the flow, on an element around it, or on one inside of it. It must be where `injectFlow()` works: for an element around the flow that is inside `<wl-flow-provider>`, or in a component with `provideFlow()`. While an item it takes is over it, it has the attribute `data-wl-drop-over`, and `zone.over()` is `true`.

| Input | Does |
|---|---|
| `dropZoneTypes` | The node types that may be added. Without it every type. |
| `dropZoneDisabled` | Nothing can be added. |
| `dropZoneAnnouncement` | What a screen reader is told after an item was added with the keyboard, `'Node added to the diagram'` by default. |

**With several flows** an item goes to the flow it is dropped on. The keyboard adds to the `nodeSourceTarget` of the item, else to the zone around it, else to the first zone of the page, so name a target when there are several.

## Where the node goes

A drop puts the `position` of the node at the pointer, at every zoom. That is its top left corner, or with `nodeOrigin` the point you chose: `[0.5, 0.5]` puts the middle of the node at the pointer. With `snapToGrid` it goes to the nearest point of the grid.

With the keyboard the `position` is the middle of the viewport. When a node is there already, the next one goes 20 units, or a step of the grid, to the right and down.

One node is one step for [undo](/guides/plugins-history).

## On a group

Without a plugin a node that is dropped on a group lies over it and is not its child. With [`wlGrouping`](/guides/plugins-grouping) on the flow it becomes a child, as a node does that is dragged onto a group: the drop is written as a node that appears and is let go where it is. `[groupOnDrop]="false"` turns that off. It happens for a drop of the pointer only, not for the keyboard and not for the command.

## The command

`dnd.insert` adds a node, and each flow with a zone has it:

::sample plugins/dnd/buttons.ts

Without `position` the node goes to the middle of the viewport. It returns the id, or `null` when nothing was added: the zone refused the type, or an interceptor the change. An [agent](/guides/agents) can call it too. It may send a type, `data` and a position and nothing else, and with `dropZoneTypes` only these types. **Set `dropZoneTypes` when agents can reach your flow**: without it any type is accepted, and a type ends up in the class name of the node.

## Your own state

A drop is a transaction. With `controlled` your application gets the changes and decides: a drop comes as two, the new node and then its position. There is nothing to drag on the server, and the flow is rendered there as without the plugin.
