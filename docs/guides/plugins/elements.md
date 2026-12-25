# The flow as a custom element

`@wireloom/elements` puts the editor into a page that is not an Angular application: plain HTML, React, Vue, or whatever can create an element. In an Angular application, use [`<wire-loom>`](/guides/getting-started) itself.

::example elements-plain-host

## Make the bundle

Write one file with what your editor needs:

::sample plugins/elements/flow-element.js

Angular packages are published half compiled, so a bundler needs the Angular linker. This script does it with esbuild. It needs `esbuild` and `@angular/compiler-cli`:

::sample plugins/elements/build-element.mjs

```sh
node build-element.mjs flow-element.js public
```

The two files that come out have Angular and the editor in them: about 200 kB of script and 4 kB of styles with gzip. The page needs nothing else from Angular.

## Put it into a page

::sample plugins/elements/plain-host.html

::sample plugins/elements/plain-host.css

::sample plugins/elements/plain-host.js

- **Give the element a size.** A custom element is `inline` and has no height by itself.
- **Load the stylesheet of the kit** in the page. The element has no shadow root, so your own styles reach your nodes, and the [CSS variables](/guides/theming) work as usual.
- **The order does not matter.** You may set properties before the element is defined.

`defineWireloomElement(name, options)` defines the element. The name is `wire-loom-element` unless you say otherwise. If it is taken, nothing happens, so two scripts may both call it.

| Option | |
|---|---|
| `parts` | What stands between the tags of `<wire-loom>` in Angular: `Background`, or `[MiniMap, { pannable: true }]` with inputs. The inputs are fixed. |
| `plugins` | The directives of plugins, such as `WlHistory`. |
| `features` | The features of `provideWireloom()`. |
| `providers` | More providers for Angular. |

Every element of the name has them. For an editor with other parts, define a second name.

## Properties

Every input of [`<wire-loom>`](/reference/core) is a property with the same name: `flow.nodes`, `flow.fitView`, `flow.isValidConnection`. The exception is `id`, which stays the id of your element. `undefined` brings the default back.

As in Angular, a change is a new array. An array that you have changed in place is the same array, and nothing happens.

An input that takes a text, a number or a switch is an attribute too, written with hyphens: `min-zoom="0.2"`, `fit-view`, `nodes-draggable="false"`. `pan-on-drag` does not exist, because its value can be a list. Arrays, objects and functions are properties only.

## Events

Every output of `<wire-loom>` is an event with the same name. What the output emits is in `event.detail`. The events do not bubble.

| In Angular | On the element |
|---|---|
| `[nodes]="nodes()"` | `flow.nodes = nodes` |
| `(nodesChange)="save($event)"` | `flow.addEventListener('nodesChange', ({ detail }) => save(detail))` |
| `(connect)="add($event)"` | `flow.addEventListener('connect', ({ detail }) => add(detail))` |
| `(init)="start($event)"` | `flow.addEventListener('init', ({ detail }) => start(detail))` |
| `[(nodes)]="nodes"` | nothing: `flow.nodes` always is the present array |

For the commands and queries, `flow.instance` is the same object as in Angular: `flow.instance.fitView()`. It is `undefined` until the flow has started, which is after the element has come into the page; the event `init` tells you.

**Who has the state?** Usually the flow applies an edit by itself, `flow.nodes` and `flow.edges` follow, and `nodesChange` and `edgesChange` tell you. With `controlled`, the flow only asks: it dispatches `nodeChanges`, `edgeChanges` and `connect`, and shows what you set. See [who owns the state](/guides/state-modes). Setting a property never dispatches the event for it, so you can answer every event with a new array without going round in circles.

## React

React 19 sets properties and adds listeners by itself. An event is `on` and its name, with the letters as they are: `onnodesChange`, not `onNodesChange`. Older versions of React only write attributes.

This one is controlled, as most editors with React Flow are:

::sample plugins/elements/react-host.jsx

`applyNodeChanges`, `applyEdgeChanges` and `addEdge` come from `@wireloom/kernel`, which has no Angular in it and needs no linker.

If a server renders the page, render the element after the hydration. An element that has started before React hydrates has a child that React does not expect:

::sample plugins/elements/react-on-a-server.jsx

## Vue

Tell the compiler that the tag is a custom element (`isCustomElement`), bind with `.prop`, and listen with `@` and the name of the event. Keep the arrays in a `shallowRef()`: `ref()` wraps every node in a proxy, and the flow compares nodes to find what has changed.

::sample plugins/elements/vue-host.js

## Your own nodes

`flow.nodeTypes` maps the `type` of a node to a function that draws it. The function runs once for each node. It gets an empty element, which is yours, and the node:

| | |
|---|---|
| `node.props` | `id`, `data`, `selected`, `dragging` and the other properties of a [custom node](/guides/custom-nodes), as they are now. |
| `node.watch(listener)` | Calls the listener now and after each change of the node. A node that is only moved has not changed. |
| `node.handle(element, options)` | Makes an element of yours a handle: `{ type: 'source', position: 'right', id: 'out' }`. |
| `node.instance` | The flow, to change the node: `node.instance.updateNodeData(id, { done: true })`. |

Return a function to clean up when the node goes. What you have watched ends by itself. The samples above do this in plain JavaScript, in React and in Vue. A component of Angular works as a node type as well.

A click selects the node as well, so your listener may run between a click on a checkbox and its `change` event, and write the old state back. Take the new value from `node.props`, not from the field: `{ done: !node.props.data.done }`.

Make the function once, outside of your component. A new function is a new way to draw, so every node of the type is drawn again.

The labels of the built-in nodes are shown as text. In your own nodes that is up to you: use `textContent`, not `innerHTML`, for what a user has written.

## When elements come and go

- Elements of a name share one Angular application. The first one in the page starts it, and it ends when the last one has left. Two names are two applications, with their own plugins and providers.
- An element that is moved within the page keeps its flow and everything in it.
- An element that is taken out ends its flow and leaves no listener behind. If it comes back, it starts again with its nodes, its edges and its viewport. The history of undo starts anew.
- What you put into the element yourself stays there, beside the flow.

## Server

On a server the import and `defineWireloomElement()` do nothing, and the element is an empty tag. If the first picture has to come from the server, you need an Angular application: see [server rendering](/guides/ssr-and-hydration).

## Content-Security-Policy

The editor works with this policy, in addition to what your page needs:

```text
script-src 'self'; style-src 'self'
```

The kit has no style attributes in its templates and adds no `<style>` element, so it needs neither `'unsafe-inline'` nor a nonce. A `style="..."` in a template of yours is refused: use a class, or a binding such as `[style.width.px]="80"`. Some plugins still have style attributes: the shapes, the lasso and the pen, the helper lines, the editable edges, the animated edge, the preview of a dragged node, the presence of others and the canvas renderer. With one of them add `style-src-attr 'unsafe-inline'`.

An Angular component of yours with `styles` needs a nonce. Pass it on in the options:

```text
providers: [{ provide: CSP_NONCE, useValue: nonce }]
```
