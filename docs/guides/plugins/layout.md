# Automatic layout

`@wireloom/layout` puts the nodes of a flow in order with an engine you choose. The nodes travel to their places, and the whole layout is one step of undo.

Install the package and the library of one engine:

```sh
npm install @wireloom/layout@next @dagrejs/dagre
```

::sample plugins/layout/tidy-up.ts

[`injectAutoLayout()`](/reference/layout#injectAutoLayout) needs the flow in its injector: a component with `provideFlow()`, one inside the flow, or a directive on it. `run()` tells you when the nodes have arrived; a good moment for `fitView()`.

## Which engine

| Engine | Entry point | Library | Good for |
|---|---|---|---|
| `dagreEngine()` | `@wireloom/layout/dagre` | `@dagrejs/dagre` | directed graphs of up to some hundred nodes |
| `elkEngine()` | `@wireloom/layout/elk` | `elkjs` | directed graphs of any size, and all other algorithms of ELK |
| `treeEngine()` | `@wireloom/layout/d3-hierarchy` | `d3-hierarchy` | trees; it is the fastest |
| `forceEngine()` | `@wireloom/layout/d3-force` | `d3-force` | graphs without a direction |
| `injectCompute().forceLayout` | [`@wireloom/compute`](/guides/plugins-compute) | none | graphs without a direction, from some hundred nodes on |

You import one engine and pay for one. This is what a library adds to your application, minified and compressed with gzip. Our own part is about 5 kB, whichever engine you take.

| Library | Adds | License |
|---|---|---|
| `@dagrejs/dagre` | 17 kB | MIT |
| `d3-hierarchy` | 3 kB | ISC |
| `d3-force` | 6 kB, loaded with the first layout | ISC |
| `elkjs` | 2 kB, and a worker of 450 kB that loads with the first layout | EPL-2.0 or GPL-3.0-or-later |

Mind the last column. ELK has other terms than the rest, and it is your application that installs and ships it.

## In a worker

A large graph takes seconds, and the page does not answer meanwhile. In a worker it does. **Your application makes the worker**, because its build has to see this line:

::sample plugins/layout/in-a-worker.ts

The file of the worker has the engine:

::sample plugins/layout/layout.worker.ts

ELK brings a worker of its own, so it gets one directly:

::sample plugins/layout/with-elk.ts

The first line of its file is all it needs. The rest is for thousands of nodes:

::sample plugins/layout/elk.worker.ts

The Angular build warns that `elkjs` is not an ES module. List it in `allowedCommonJsDependencies` of your `angular.json`.

Every engine works without a worker as well, for a small graph or in a test. ELK then comes with everything in one file, so all of it is in your page:

::sample plugins/layout/elk-in-the-page.ts

A worker that is stopped is ended, and the next layout starts a new one. When the script of ELK's worker cannot be loaded, ELK says nothing and the layout does not end; `cancel()` ends it.

## Groups

Children are arranged inside their parent, and the parent gets the size they need plus `padding`. An edge between children of two groups counts as an edge between the groups. Leave room for a title with `padding: { top: 40, right: 20, bottom: 20, left: 20 }`.

## Layout by itself

With `auto: true` a layout runs for the first nodes and after each change that needs one: a node or an edge comes, goes or is hidden, a node changes its size or its parent, an option changes. Moving a node does not start one. Neither do undo, redo and the changes of other people in a shared document, because the positions come with them.

A further layout does not start from nothing. A group in which nothing has changed keeps its arrangement and costs nothing. In a group that has changed, nodes keep their order side by side as far as the engine can: dagre and ELK keep the order in a layer, a tree the order of the children, and a force layout starts from where the nodes are. `run({ restart: true })` forgets all that.

## What happens to a node that

- **has no size yet**: the layout waits until every visible node is measured.
- **is hidden**: it stays where it is, with everything inside it.
- **is fixed**: it stays where it is, and the others are placed around it as a whole. Fixed are the nodes with `draggable: false`; the option `fixed` takes a function of your own. An engine may put another node on top of a fixed one, because these libraries know no fixed nodes; only `forceEngine()` keeps clear of them.
- **somebody moves while the layout is computed**: it stays where they put it.
- **is removed meanwhile**: it stays away. One that is added stays where it is until the next layout.
- **somebody moves while it travels**: it is theirs, and the others arrive at once.

A second `run()` takes the place of the first, whose result is never applied. `cancel()` sends travelling nodes back. Undo while nodes travel does that too.

For somebody who has asked their system for less motion the nodes do not travel. On the server nothing is laid out and no worker starts: render the positions you have stored, or lay out in the browser.

## Thousands of nodes

Use ELK in a worker. While it computes, the page draws and answers. Moving the nodes is work for the flow, though, and that is not in the worker. With 5,000 nodes the journey has only a handful of steps, of about a tenth of a second each. `duration: 0` makes one pause of about a quarter of a second of it. Set `onlyRenderVisibleElements` on the flow in both cases.

## An engine of your own

An engine gets plain data and returns positions, at once or later. It knows nothing of the flow, so it runs in a worker with [`serveLayout()`](/reference/layout#serveLayout) unchanged.

::sample plugins/layout/own-engine.ts

Only the places of the nodes relative to each other count. The `AbortSignal` in the second argument tells a long computation that nobody waits any more. When `incremental` is true, `x` and `y` of the nodes are worth keeping.
