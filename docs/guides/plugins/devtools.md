# Developer tools

`<wl-devtools>` is a panel that shows what a flow holds and what it does: its nodes and edges, each transaction, which gesture got the pointer, the commands with their keys, and how much each frame writes.

::sample plugins/devtools/editor.ts

::example flow-devtools

It is a button until you open it, and it listens to the flow only while it is open. `[(open)]` opens it from your code.

Put it where `injectFlow()` works: inside the flow, or beside it in `<wl-flow-provider>` or in a component with `provideFlow()`. It belongs to that one flow, so several flows on a page can each have their own.

## The tabs

| Tab | Shows |
|---|---|
| Nodes, Edges | 50 at a time, with a search in the id, the type and the label, and a filter for the selection. Open one to see your object and what the flow has worked out for it. The values follow the flow while you edit. |
| Viewport | Position, zoom, size, and the part of the flow that is on the screen. |
| Log | The last 100 transactions with origin, label, changes and inverse. A drag is one line. |
| Input | The gesture that runs, and for the last 20 presses which gesture could ask for the pointer, which rule decided, and who got it. |
| Commands | Every registered command with its keys, and whether it can run now. |
| Performance | The time between frames, and the nodes and edges written. The numbers can stay over the flow while you work. |

**Why does this node not move?** Press on it and open "Input".

**Who changed this node?** Open it in "Nodes" and choose "What changed it". The log then shows only the transactions with that node.

A flow with `controlled` writes nothing itself. The log shows what it proposes to you.

What you write to your own array is no transaction, so it is in the inspector and not in the log.

"Written" is what the flow wrote to its elements in the last frame that changed something, whether a transaction, an array of yours or an option of a node was the reason. The time between frames is that of the whole page.

Functions, getters and cycles in your data are named, not run or followed, and long values are cut.

## Production

The panel is not in a production build. `<wl-devtools>` is an empty element there, of about half a kilobyte.

**To leave out that as well**, so that not a byte remains, put the component behind `ngDevMode`:

::sample plugins/devtools/left-out.ts

`isDevMode()` does not do this. It is asked at run time, so the build has to keep the element.

**To have the panel in production**, for example on a page for your support team, provide it:

::sample plugins/devtools/support-view.ts

It shows everything in the data of the nodes and edges to whoever opens the page. The decisions about a press are told by development builds only.

On the server it renders nothing, with or without `provideDevtools()`.

## The look

It has no stylesheet to import. It follows the `color-scheme` of the page, and `--wl-devtools-width` and `--wl-devtools-height` set its size.
