# Work together

`wlCollab` lets several people edit one diagram at the same time. It keeps the flow and a [Yjs](https://yjs.dev) document the same. Yjs merges what everybody does, also after somebody was offline.

The package is `@wireloom/collab`, and needs `yjs` beside it. It has no server and no network: you choose a Yjs provider, and it carries the document. Any provider will do. It has been tried with `y-websocket` 3.1 and Hocuspocus 4.11.

How soon the others notice that somebody has left, and how soon a lost connection is tried again, is up to the provider and its server. With `y-websocket`, somebody who has reconnected and then reloads the page can be listed twice for up to 30 seconds.

::sample plugins/collab/editor.ts

::sample plugins/collab/connection.ts

::example collab-two-clients

| Input | Does | Default |
|---|---|---|
| `wlCollab` | The document, or a map in it. `undefined`: the flow is alone. | required |
| `collabSeed` | Whether a document nobody has used yet gets the nodes and edges of the flow. With `false` the flow becomes empty. | `true` |
| `collabAwareness` | Where to say who is here: the `awareness` of your provider. Without it nobody sees anybody. | none |
| `collabUser` | `{ name, color }`. The colour is `#rrggbb`. | no name, a colour from a palette |

In a `Y.Doc` the diagram is in the map `wireloom`. For several diagrams in one document, give each flow a map of its own: `doc.getMap('board-1')`. Inside `<wl-flow-provider>`, put the directive on the provider.

**Wait for your provider.** Give the flow the document when the provider has loaded it, as above. A document that is still on its way looks empty, and an empty one is filled. If two people fill it with the same diagram, it is there once. If their diagrams differ, both are in it.

## What the others see

Every committed transaction of your flow is one update. A drag is sent while it goes on, once for each frame at most. What others do comes in as one transaction with the origin `remote`: your interceptors and `(transaction)` see it. It is not sent back.

| Shared | Not shared |
|---|---|
| Every field of a node or an edge, also those only you know. | `selected`, `dragging`, `resizing`, `measured`, and sizes the browser has found out. |
| Each key of `data`. | A function, a `Date` or an instance of a class. It stays in your flow, and `(flowError)` says that the others do not have it. |
| The order of the nodes and of the edges. | The viewport. It is part of the presence below. |

The flow does not hear two kinds of changes. Call `publish()` after them:

- what you write to your own signal behind `[(nodes)]` or `[(edges)]`,
- every change of a `controlled` flow, because your application decides what becomes of it.

::sample plugins/collab/controlled.ts

`publish()` compares the whole flow with the document, so what is not in your arrays is deleted for everybody.

## When two people change the same thing

| What happens at the same time | What everybody has then |
|---|---|
| Two fields of a node, or two keys of its `data` | Both changes. |
| The same field or the same key | One of the two, the same for everybody. A list or an object inside `data` is one value. |
| Somebody deletes a node, somebody else changes it | It is deleted. |
| Somebody deletes a node, somebody else connects it or puts a child into it | The edge or the child is not shown. It stays in the document, and is there again when the node is, for example after an undo. |
| Two people put two nodes into each other | The one with the smaller id is shown without its parent until somebody moves one of them out. |
| Two people put something in the same place of the order | Both are there, in the same order for everybody. |

Give new nodes and edges ids nobody else can have at the same moment, such as `crypto.randomUUID()`. Two different nodes with the same id become one.

## Undo

With [`wlHistory`](/guides/plugins-history) on the same flow, undo takes back your own steps. What others do is no step of yours. A field somebody else has changed since stays as they left it, and undo does not bring back a node somebody else has deleted.

## Who else is there

`<wl-collab-presence />` in the flow shows the cursor of each person with the name, and a frame around what they have selected. Your own selection stays as it is. Cursors keep their size at every zoom, and are sent every 50 milliseconds at most.

It is only a picture, hidden from assistive technology. `injectCollab()` has the same as data, for a list of names or a button that goes to somebody:

::sample plugins/collab/who-is-there.ts

Each of the `participants()` has `clientId`, `name`, `color`, `cursor`, `selection` and `viewport`. Somebody with two windows is there twice. The flow uses the field `wireloom` of the awareness, so use one awareness for each diagram.

`LocalAwareness` connects clients in one page. It is for tests and demonstrations.

## What comes from others is not trusted

An old, broken or hostile client can write anything into the document. Every element is checked before it reaches your flow. One that is not in order is left out, `(flowError)` says why, and the rest is shown. A name is shown as text, and a colour is used only if it is one.

- **`data` is passed on as it is.** The library cannot know what yours should look like. Check it before a node uses it in a link or in `innerHTML`. A `style` or a `className` of a node comes from others too, and a style can load an image.
- **Who may write is for your server to decide.** Everybody with the document can change and delete everything in it. An interceptor or `nodesDraggable="false"` holds back your own user only.

A document from a newer version of the package is left alone: the flow keeps what it has and shares nothing.

## Good to know

- **Saving:** use a persistence for Yjs, which stores the document. [`wlPersistence`](/guides/plugins-persistence) stores a flow; what it loads replaces the flow of one person and is not shared.
- **The server** renders what is in your signals. The document is read in the browser after the hydration.
- **Another document** in `wlCollab` replaces what is in the flow. With `undefined` the flow keeps what it has. Call `clear()` of the history after either.
- **Large diagrams:** loading is one transaction. The move of one node looks at this node only.
