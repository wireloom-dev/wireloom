# Spatial indexes for very large graphs

The flow asks a spatial index what is in view, in the selection rectangle and near the pointer. The default is a grid, and it is the right choice for most flows. `@wireloom/plugins/spatial-index` has three others for tens of thousands of nodes. They give the same answers in the same order, so changing the index changes the speed and nothing else.

::sample plugins/spatial-index/large-diagram.ts

[`withSpatialIndex()`](/reference/primitives#withSpatialIndex) is the only change. The flow makes one index each for its nodes, their handles and its edges. You pay for the index you import: 1.7 to 2.6 kB, compressed.

::example spatial-indexes

## Which one

| Your graph | Index |
|---|---|
| Up to about 10,000 nodes | the default: the others save less than a millisecond on a question |
| Large, and mostly looked at | `packedRTree` |
| Large and crowded in places, with nodes and edges that come and go | `dynamicRTree` |
| Large, with big groups over small nodes, or edited all the time | `hierarchicalGrid` |

- **`packedRTree`** sorts everything once. Its answers were the fastest for every shape we measured, or as fast as those of `dynamicRTree`. A node that moves keeps its place in the tree. New nodes wait beside it. After about 1,600 of them in a graph of 100,000, or when a quarter of the graph has changed, the next question sorts everything again. That was a pause of 30 to 80 ms.
- **`dynamicRTree`** takes nodes in one by one and has no such pause. Its answers are nearly as fast. A change costs about twice as much as with the default.
- **`hierarchicalGrid`** has a grid for each size of node, so a group costs as little as a leaf. Its changes are the cheapest. It is the slowest of the three when much of the graph is in view.

## Where the default is better

- **Changing one entry of 100,000** costs less than with either R-tree. This is the time of one node, so it counts when you move thousands at once.
- **Everything in view of a small graph.** With 1,000 nodes and all of them in view, the default took about 0.1 ms and the others about 0.2 ms.
- **Groups in groups, zoomed far out:** faster than `hierarchicalGrid`.
- **It costs nothing**, because it is in the library already.

Look at the size of the numbers below before you change anything. A question takes some millionths of a second, and a frame has 16,000 of them. When a large flow is slow, it is mostly the rendering: read [Performance](/guides/performance) first, and set `onlyRenderVisibleElements`.

## The measurements

100,000 entries, in microseconds, and for the build in milliseconds. Each number is the middle one of three runs in Node on a machine that did other work too. So compare the columns, and do not take the numbers for your own machine.

**A regular diagram**: nodes of one width in columns and rows. This is what `packedRTree` is for.

| | default | `packedRTree` | `dynamicRTree` | `hierarchicalGrid` |
|---|---|---|---|---|
| Build (ms) | 147 | 117 | 134 | 97 |
| Nodes in a view of 1920 by 1080 | 69 | 33 | 36 | 49 |
| The same at a zoom of 0.1 | 3,130 | 1,570 | 1,680 | 2,560 |
| Nodes in 40 by 40 around the pointer | 4.2 | 3.1 | 3.7 | 3.6 |
| Nearest node within 20 | 3.9 | 2.6 | 3.0 | 3.4 |
| Change one node | 1.3 | 1.7 | 2.6 | 1.1 |
| Remove, add and look (mean) | 61 | 70 | 32 | 42 |
| The longest of these (ms) | 1.0 | 46 | 1.1 | 0.9 |

**A skewed layout**: 200 clusters far apart, crowded in the middle, the largest with more than a hundred times the nodes of the smallest. This is what `dynamicRTree` is for.

| | default | `packedRTree` | `dynamicRTree` | `hierarchicalGrid` |
|---|---|---|---|---|
| Build (ms) | 263 | 136 | 139 | 118 |
| Nodes in a view of 1920 by 1080 | 186 | 76 | 80 | 98 |
| The same at a zoom of 0.1 | 2,090 | 566 | 559 | 1,120 |
| Nodes in 40 by 40 around the pointer | 10.8 | 4.7 | 5.3 | 6.5 |
| Nearest node within 20 | 10.4 | 4.4 | 5.1 | 6.4 |
| Change one node | 1.5 | 1.9 | 2.8 | 1.2 |
| Remove, add and look (mean) | 306 | 139 | 80 | 121 |
| The longest of these (ms) | 7.5 | 72 | 3.8 | 4.8 |

**Groups in groups**: 25 nodes in a group, 16 groups in the next, up to a width of 200,000. This is what `hierarchicalGrid` is for.

| | default | `packedRTree` | `dynamicRTree` | `hierarchicalGrid` |
|---|---|---|---|---|
| Build (ms) | 83 | 63 | 76 | 53 |
| Nodes in a view of 1920 by 1080 | 42 | 22 | 25 | 32 |
| The same at a zoom of 0.1 | 1,520 | 1,380 | 1,420 | 1,890 |
| Nodes in 40 by 40 around the pointer | 10.0 | 4.4 | 5.1 | 4.6 |
| Nearest node within 20 | 9.5 | 3.3 | 3.7 | 3.8 |
| Change one node | 1.2 | 1.5 | 2.5 | 1.0 |
| Remove, add and look (mean) | 96 | 72 | 49 | 48 |
| The longest of these (ms) | 8.5 | 47 | 2.0 | 0.9 |

To measure on your machine, run `node packages/plugins/spatial-index/spatial-index.bench.mjs` in the repository. It takes about a minute.

## Good to know

- **Lines without a width** are looked at by every question, in every index. The flow gives its edges a width of at least 1.
- **On the server** an index gives the same answers as in the browser. With `onlyRenderVisibleElements` the server sends every node it has no size and handles for, so do not put a very large graph into the first page.
- **An index of your own** needs the methods of [`SpatialIndex`](/reference/kernel#SpatialIndex), see [Writing a plugin](/guides/plugins-writing-a-plugin#a-spatial-index).
