# WP-026: names of the drag session, and the upstream drag in the oracle

Status: done
Requested by: agent-026 on 2026-12-23
Blocks: nothing. The second point turns recorded fixtures into a live comparison.

## Need
1. The brief names `moveNodes` and `DragModifier`; the stubs named `dragSession`, `DragState` and `snapToGridModifier`.
   The other public names come from this work package and are not in the glossary.
2. The traces in `drag.spec.ts` were recorded by hand from the installed `XYDrag`. The oracle cannot run it, because it
   needs a DOM. It turns out to need very little of one: a bare event target and a rectangle are enough. A kernel spec
   may not import upstream, so the recorder has no place in the paths of WP-026.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, below **interaction session**: "**drag session** | `dragSession`, started with a
   `DragInput` (the pressed node, or `null` for the nodes-selection box). It takes `DragGeometry` and `DragOptions` and
   returns `DragEffect`s, among them the `DragSessionEvent`s. `moveNodes(nodeIds, delta, context)` is the same position
   pipeline without a pointer, with `MoveNodesGeometry` and `MoveNodesOptions`."
2. A file `tools/oracle/src/upstream/drag-session.ts`, exported as `dragSession`, from the recorder below. A scenario is
   plain data, so `differential()` can generate it.

## Alternatives considered
For 2: leave it to WP-304, which compares both libraries in a browser. That works and is slower by orders of magnitude;
75 000 generated drags took about four minutes here.

## Meanwhile
Everything is implemented under these names, and the recorded traces are part of `drag.spec.ts`.

## The recorder
```js
// Runs a pointer trace through the published XYDrag of @xyflow/system 1.0.1 with a minimal event target instead of a DOM.
import { XYDrag, adoptUserNodes, updateAbsolutePositions, handleExpandParent, applyNodeChanges, NodeChangeset } from '@xyflow/system';

const box = { left: 7, top: 9, width: 600, height: 400 };
class Target {
  listeners = [];
  addEventListener(type, fn) { this.listeners.push([type, fn]); }
  removeEventListener(type, fn) { this.listeners = this.listeners.filter(([t, f]) => t !== type || f !== fn); }
  fire(type, event) { for (const [t, f] of [...this.listeners]) if (t === type) f.call(this, event); }
}
let frames = [];
globalThis.requestAnimationFrame = (fn) => { frames.push(fn); return frames.length; };
globalThis.cancelAnimationFrame = () => { frames = []; };
globalThis.MouseEvent = class MouseEvent {};
export const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

export function adopt(nodes, options) {
  const lookup = new Map(), parents = new Map();
  adoptUserNodes(nodes, lookup, parents, options);
  updateAbsolutePositions(lookup, parents, options);
  return { lookup, parents };
}
export const positionsOf = (nodes) => Object.fromEntries(nodes.map((n) => [n.id, [n.position.x, n.position.y, ...(n.width === undefined ? [] : [n.width, n.height])]]));

/** scenario: { nodes, nodeId, options, viewport:[x,y,zoom], steps:[ ['down',x,y] | ['move',x,y] | ['frame'] | ['up',x,y] ] } */
export async function upstream(scenario) {
  frames = [];
  let nodes = structuredClone(scenario.nodes);
  const { options } = scenario;
  let transform = [...scenario.viewport];
  let log = [];
  const view = Object.assign(new Target(), { document: { documentElement: { style: {} } } });
  const element = Object.assign(new Target(), { parentNode: { getBoundingClientRect: () => box, clientLeft: 0, clientTop: 0 }, getBoundingClientRect: () => box, style: { setProperty() {} }, contains: () => true });
  let state = adopt(nodes, options);
  const names = (list) => list.map((n) => [n.id, n.position.x, n.position.y, n.dragging]);
  const store = () => ({
    nodes, nodeLookup: state.lookup, edges: [], transform, ...options,
    domNode: { getBoundingClientRect: () => box },
    panBy: ({ x, y }) => { transform = [transform[0] + x, transform[1] + y, transform[2]]; return Promise.resolve(true); },
    unselectNodesAndEdges() {},
    onNodeDragStart: (_e, node, list) => log.push(['nodeDragStart', node.id, names(list)]),
    onNodeDrag: (_e, node, list) => log.push(['nodeDrag', node.id, names(list)]),
    onNodeDragStop: (_e, node, list) => log.push(['nodeDragStop', node.id, names(list)]),
    onSelectionDragStart: (_e, list) => log.push(['selectionDragStart', names(list)]),
    onSelectionDrag: (_e, list) => log.push(['selectionDrag', names(list)]),
    onSelectionDragStop: (_e, list) => log.push(['selectionDragStop', names(list)]),
    // packages/react/src/store/index.ts, updateNodePositions
    updateNodePositions: (items, dragging) => {
      const changes = [], children = [];
      for (const [id, item] of items) {
        const node = state.lookup.get(id);
        const expand = !!(node?.expandParent && node?.parentId && item.position);
        changes.push({ id, type: 'position', dragging, position: expand ? { x: Math.max(0, item.position.x), y: Math.max(0, item.position.y) } : item.position });
        if (expand) children.push({ id, parentId: node.parentId, rect: { ...item.internals.positionAbsolute, width: item.measured.width ?? 0, height: item.measured.height ?? 0 } });
      }
      if (children.length) changes.push(...handleExpandParent(children, state.lookup, state.parents, options.nodeOrigin));
      nodes = applyNodeChanges(nodes, new NodeChangeset(structuredClone(changes)));
      state = adopt(nodes, options);
    },
  });
  const drag = XYDrag({ getStoreItems: store });
  drag.update({ domNode: element, isSelectable: false, ...(scenario.nodeId === null ? {} : { nodeId: scenario.nodeId }) });
  const event = (type, x, y) => Object.assign(new MouseEvent(), { type, clientX: x + box.left, clientY: y + box.top, button: 0, view, target: element, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  const result = [];
  for (const [kind, x, y] of scenario.steps) {
    log = [];
    if (kind === 'down') element.fire('mousedown', event('mousedown', x, y));
    if (kind === 'move') view.fire('mousemove', event('mousemove', x, y));
    if (kind === 'up') view.fire('mouseup', event('mouseup', x, y));
    if (kind === 'frame') { const due = frames; frames = []; for (const fn of due) fn(); }
    await settle();
    result.push({ positions: positionsOf(nodes), viewport: [transform[0], transform[1]], events: log });
  }
  return result;
}
```

## Outcome

Accepted 2026-12-23: the names. The recorder stays in this file and is not added to the oracle: the installed upstream version is pinned, so the recorded traces cannot go stale, and WP-304 compares both libraries live. Whoever moves the pin runs it again.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
