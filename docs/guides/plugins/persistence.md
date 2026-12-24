# Save and restore

`wlPersistence` on the flow keeps a diagram: it loads what is stored under its key, and from then on saves a moment after each change.

::sample plugins/persistence/editor.ts

::example persistence-autosave

In the template, `#persistence="wlPersistence"` gives you the same as `injectPersistence()`. Inside `<wl-flow-provider>`, put the directive on the provider.

| Input | Does | Default |
|---|---|---|
| `wlPersistence` | The key. With another one, the flow loads what is stored there. | required |
| `storageAdapter` | Where to store it. | `localStorageAdapter()` |
| `autosave` | `false`: nothing happens until you call `restore()` and `save()`. | `true` |
| `autosaveDelay` | How many milliseconds without a change to wait. | `1000` |
| `snapshotVersion`, `snapshotMigrations` | See "Versions" below. | `1`, none |

| Method or signal | |
|---|---|
| `save()` | Saves now. Resolves with whether it is stored. |
| `saveSoon()` | Saves after the delay, for changes the flow does not know about. |
| `restore()` | Replaces the flow by what is stored. `restore({ viewport: false })` stays where the user is. |
| `remove()` | Removes what is stored. The flow stays as it is. |
| `unsaved()` | Whether there are changes that are not stored yet. |
| `loading()` | Whether a snapshot is on its way. What the user changes meanwhile is replaced by it. |
| `error()` | Why the last save or restore did not work. It is in `(flowError)` too. |

None of the methods rejects. Show `error()` to your users: it is the only sign that their work is not stored.

## Where to store

| Adapter | For |
|---|---|
| `localStorageAdapter()` | Small diagrams. All pages of an origin share about 5 MB, and the page stands still while it writes. |
| `indexedDbAdapter()` | Large diagrams. It has much more room and writes beside the page. |
| Your own | Your server, a file, anything with a key. |

An adapter has three functions. They may return at once or with a promise, and may throw.

::sample plugins/persistence/own-storage.ts

## What is saved, and when

A snapshot has the nodes, the edges, the viewport and two versions. It is plain data. It does not have the selection or what a drag leaves in a node. A function, a `Date` or an instance of a class in `data` cannot be stored: nothing is saved, and `error()` says where it is.

The autosave follows the committed transactions of the flow. A whole drag is one, so it is one save, after the pause. Somebody who never pauses is saved after ten delays all the same. A selection is no change, and neither is moving the viewport, which is saved with the next change.

The flow does not hear two kinds of changes. Call `saveSoon()` after them:

- what you write to your own signal behind `[(nodes)]` or `[(edges)]`,
- every change of a `controlled` flow, because your application decides what becomes of it.

| What if | Then |
|---|---|
| the page is closed before the pause is over | it is saved at once, also when a phone puts the page into the background. `localStorage` is safe. IndexedDB nearly always finishes what it has begun; a request to a server needs `keepalive`, which has a limit of 64 KB. To be sure, ask before the page is left while `unsaved()` is `true`. |
| the flow is destroyed | what waits is saved. |
| the storage is full or blocked, as in some private windows | `error()` has the code `storage` and `unsaved()` stays `true`. The next change tries again. |
| a save takes longer than the next change | the next one waits for it, and only the last one that waits is sent. An older snapshot never arrives after a newer one. Only when the page is closed nothing waits. |
| two tabs save under the same key | the last one wins, and the changes of the other are lost. Nothing is merged. Use a key for each tab, or work together with the collaboration package. |

## What a restore does

What is stored may be old, broken or written by somebody else, so all of it is checked before the flow changes. Then the nodes and edges are replaced in one transaction: you get all of it or nothing. An interceptor of yours sees it like any other transaction.

- **Broken, or from a newer version:** the flow stays as it is, `error()` says why, and the autosave stops, so that it does not overwrite what a newer version of your application can still read. `save()` or `remove()` starts it again.
- **Undo:** a restore you ask for is one step, which [`wlHistory`](/guides/plugins-history) takes back. Loading at the start and with another key is not. After you have loaded another diagram, call `clear()` of the history.
- **Controlled flows:** the changes come with `(nodeChanges)` and `(edgeChanges)`, and your application applies them.
- **The viewport** is restored too, and wins over `fitView` at the start.
- **`data` is passed on as it is.** The library cannot know what yours should look like. If a snapshot can come from another person, check `data` before a node uses it in a link or in `innerHTML`. A style in it can load an image.

On the server nothing is loaded and nothing is stored. The page is rendered with what your signals have, and the browser loads the snapshot after the hydration, so the user sees the start for a moment. If the diagram comes from your server anyway, give it to your signals there and use `[autosave]="false"`.

## Versions

Raise `snapshotVersion` when you change what is in your nodes and edges, and say how to get there from the version before:

::sample plugins/persistence/migrations.ts

A migration gets the nodes and edges as plain data, because they are not what your types say yet. It runs before the check. There has to be one for every version.

`toSnapshot()` and `fromSnapshot()` do the same without a flow, for a file to download or for a test on your server. `fromSnapshot()` throws a `PersistenceError` with a `code`.
