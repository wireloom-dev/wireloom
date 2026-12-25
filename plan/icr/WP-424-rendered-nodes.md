# WP-424: a renderer decides which nodes get an element

Status: done
Requested by: agent-424-lod on 2026-12-24
Blocks: the level of detail without elements. The commit of this request stands alone, so it can be judged and left out alone

## Need

With `levelOfDetail` the renderers hide the elements of small nodes. They are still in the page: the browser lays them out and composes them, and they take their memory. To take them out, something has to tell the kit which nodes get an element.

What is there does not do it:

- `onlyRenderVisibleElements` decides the same thing, but by the viewport alone, and it belongs to the application.
- `SPATIAL_INDEX_FACTORY` could leave nodes out, and would leave them out of the selection, the hits and the connections as well.
- `node.hidden` is data of the application, and hides the edges too.

## Smallest change that would work

One signal in `SpatialService`, between the list of nodes and `visibleNodeIds`. The kit and every headless template read `visibleNodeIds` already, so nothing else changes.

```diff
   /** The nodes to render: all, or with `onlyRenderVisibleElements` the ones in view. In rendering order. */
   abstract readonly visibleNodeIds: Signal<readonly string[]>;
+  /**
+   * Leaves nodes out of {@link visibleNodeIds}, for an extension that shows them without an element. It receives what
+   * would be rendered and gives back what is, in the order of the nodes. It may read other signals, and it need not
+   * read this one: who does follows every step of the viewport. All of them by default. The other answers of this
+   * service are not changed by it.
+   */
+  abstract readonly nodeFilter: WritableSignal<(ids: Signal<readonly string[]>) => readonly string[]>;
```

```diff
-  override readonly visibleNodeIds = computed(() => (this.culling() ? this.nodesInView() : this.nodes.ids()));
+  private readonly renderable = computed(() => (this.culling() ? this.nodesInView() : this.nodes.ids()));
+  override readonly nodeFilter = signal((ids: Signal<readonly string[]>) => ids());
+  override readonly visibleNodeIds = computed(() => this.nodeFilter()(this.renderable));
```

Cost: 31 bytes. `@wireloom/primitives` has 61,467 of 61,500 with it, and 61,436 without. If the filter received the ids instead of the signal it would be 19, but then a renderer without any element would still ask what is in view at every step of a pan, which takes longer than painting 10,000 nodes.

Without a filter the list is the same array as before, so nothing renders again, and the server and the hydration see no difference. `visibleEdgeIds` is left alone: an edge needs no element of its nodes.

For the glossary, in the row of `SpatialService`: "The spatial indexes kept in step with the stores; visible ids and queries. `nodeFilter` leaves nodes without an element."

## Alternatives considered

- A token with a multi provider, like the other extension points: it costs more bytes, and the filter has to be there before the flow, although it depends on the canvas of the flow.
- A list of ids to leave out instead of a function: 10,000 ids would be written on every change, and the one who writes it would have to follow the list of nodes to keep up.
- A filter in the kit only: headless flows would keep all elements, and the primitives already name this list "the nodes to render".
- Nothing: hidden elements, as they are. The numbers are in `plan/reports/WP-424-level-of-detail.md`.

## Meanwhile

The level of detail is built on it, in a commit of its own behind this one. Elements that a template renders without asking `visibleNodeIds` are hidden as before.

## Outcome

Accepted and in the primitives. It is one signal in a place both authoring modes read already, costs 31 B, and without a filter nothing is different.
