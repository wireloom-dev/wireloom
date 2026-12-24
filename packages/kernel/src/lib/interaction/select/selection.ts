/*
 * The rules of selecting without a pointer to follow: a click, the start of a drag, select all and
 * clear, and the box around a selection.
 * Ported from xyflow packages/react/src at 510a0c407862637b4ee4e8c43ef17174e770fce0:
 * components/Nodes/utils.ts, components/NodeWrapper/index.tsx, components/EdgeWrapper/index.tsx,
 * components/NodesSelection/index.tsx, container/Pane/index.tsx and store/index.ts; and from
 * packages/system/src/xydrag/XYDrag.ts.
 */
import { selectionChange } from '../../changes/index.js';
import { getInternalNodesBounds } from '../../graph/index.js';
import type { EdgeBase, InternalNode, NodeBase, Rect, SelectionChange } from '../../model/index.js';

/** The ids of the selected nodes and edges. */
export type SelectedIds = Readonly<{ nodeIds: readonly string[]; edgeIds: readonly string[] }>;

/** What to change so that the selection is as a rule says. Both lists are empty when it already is. */
export type SelectionChanges = Readonly<{
  nodeChanges: readonly SelectionChange[];
  edgeChanges: readonly SelectionChange[];
}>;

/** What was clicked. The nodes-selection box and a panel are not click targets. */
export type ClickTarget =
  | Readonly<{ kind: 'pane' }>
  | Readonly<{ kind: 'node'; node: Readonly<Pick<NodeBase, 'id' | 'selectable' | 'draggable'>> }>
  | Readonly<{ kind: 'edge'; edge: Readonly<Pick<EdgeBase, 'id' | 'selectable'>> }>;

/** The options {@link selectOnDragStart} reads, named as those of the flow. */
export type DragSelectionOptions = Readonly<{
  elementsSelectable: boolean;
  /** Whether the multi-selection key is held. */
  multiSelectionActive: boolean;
  selectNodesOnDrag: boolean;
}>;

/** The options {@link selectOnClick} reads, named as those of the flow. */
export type ClickSelectionOptions = DragSelectionOptions &
  Readonly<{ nodesDraggable: boolean; nodeDragThreshold: number }>;

/** The part of a node or an edge that says whether it is and can be selected. */
export type SelectableElement = Readonly<{
  id: string;
  selected?: boolean | undefined;
  selectable?: boolean | undefined;
  hidden?: boolean | undefined;
}>;

const nothing: SelectionChanges = { nodeChanges: [], edgeChanges: [] };

const changesTo = (selected: boolean, ids: readonly string[]): SelectionChange[] =>
  ids.map((id) => selectionChange(id, selected));

/** The changes that lead from one list of selected ids to another. */
function flip(from: readonly string[], to: readonly string[]): SelectionChange[] {
  if (from === to) return [];
  const before = new Set(from);
  const after = new Set(to);
  return [
    ...changesTo(
      false,
      from.filter((id) => !after.has(id)),
    ),
    ...changesTo(
      true,
      to.filter((id) => !before.has(id)),
    ),
  ];
}

/**
 * Whether an element can be selected. Its own field `selectable` wins over the option of the flow.
 *
 * @param element - the node or the edge
 * @param elementsSelectable - the option of the flow
 */
export function isSelectable(element: Pick<SelectableElement, 'selectable'>, elementsSelectable: boolean): boolean {
  return element.selectable ?? elementsSelectable;
}

/**
 * The changes after which exactly these elements are selected. Unlike `getSelectionChanges` it reads
 * the two selections and no other element.
 *
 * @param selected - what is selected now
 * @param next - what to select
 */
export function replaceSelection(selected: SelectedIds, next: SelectedIds): SelectionChanges {
  return { nodeChanges: flip(selected.nodeIds, next.nodeIds), edgeChanges: flip(selected.edgeIds, next.edgeIds) };
}

/**
 * The changes that deselect everything.
 *
 * @param selected - what is selected now
 */
export function clearSelection(selected: SelectedIds): SelectionChanges {
  return { nodeChanges: changesTo(false, selected.nodeIds), edgeChanges: changesTo(false, selected.edgeIds) };
}

/**
 * The changes that select every node and edge that can be selected. What is already selected stays.
 * Hidden elements are left out: nobody could click them, and a delete would remove what nobody sees.
 *
 * @param nodes - every node
 * @param edges - every edge, with the default options filled in
 * @param elementsSelectable - the option of the flow; the field `selectable` of an element wins
 */
export function selectAll(
  nodes: Iterable<SelectableElement>,
  edges: Iterable<SelectableElement>,
  elementsSelectable: boolean,
): SelectionChanges {
  const select = (elements: Iterable<SelectableElement>): SelectionChange[] => {
    const changes: SelectionChange[] = [];
    for (const element of elements) {
      if (!element.selected && !element.hidden && isSelectable(element, elementsSelectable))
        changes.push(selectionChange(element.id, true));
    }
    return changes;
  };
  return { nodeChanges: select(nodes), edgeChanges: select(edges) };
}

/** What pressing a selectable node means, at a click or at the start of a drag. */
function selectNode(selected: SelectedIds, id: string, multiSelectionActive: boolean): SelectionChanges {
  if (!selected.nodeIds.includes(id)) {
    return multiSelectionActive
      ? { nodeChanges: [selectionChange(id, true)], edgeChanges: [] }
      : replaceSelection(selected, { nodeIds: [id], edgeIds: [] });
  }
  return multiSelectionActive ? { nodeChanges: [selectionChange(id, false)], edgeChanges: [] } : nothing;
}

/**
 * What a click selects.
 *
 * - **Pane.** Clears the selection, unless `elementsSelectable` is off.
 * - **Node.** An unselected one replaces the selection, a selected one keeps it as it is. With the
 *   multi-selection key it is added or taken away.
 * - **Edge.** Replaces the selection, also when the edge is selected. With the multi-selection key it is
 *   added or taken away.
 *
 * A click on an element that cannot be selected changes nothing. Neither does one on a node that the
 * press has selected already: with `selectNodesOnDrag` and a `nodeDragThreshold` of 0 the drag starts
 * with the press, and {@link selectOnDragStart} is asked then.
 *
 * @param selected - what is selected now
 * @param target - what was clicked
 * @param options - the options of the flow and whether the multi-selection key is held
 * @example
 * ```ts
 * const { nodeChanges, edgeChanges } = selectOnClick(
 *   { nodeIds: ['a'], edgeIds: [] },
 *   { kind: 'node', node: { id: 'b' } },
 *   options,
 * );
 * // a is deselected and b is selected
 * ```
 */
export function selectOnClick(
  selected: SelectedIds,
  target: ClickTarget,
  options: ClickSelectionOptions,
): SelectionChanges {
  const { elementsSelectable, multiSelectionActive } = options;
  if (target.kind === 'pane') return elementsSelectable ? clearSelection(selected) : nothing;
  if (target.kind === 'node') {
    const { node } = target;
    const isDraggable = node.draggable ?? options.nodesDraggable;
    const isDone = options.selectNodesOnDrag && isDraggable && options.nodeDragThreshold <= 0;
    return isSelectable(node, elementsSelectable) && !isDone
      ? selectNode(selected, node.id, multiSelectionActive)
      : nothing;
  }
  const { edge } = target;
  if (!isSelectable(edge, elementsSelectable)) return nothing;
  return multiSelectionActive
    ? { nodeChanges: [], edgeChanges: [selectionChange(edge.id, !selected.edgeIds.includes(edge.id))] }
    : replaceSelection(selected, { nodeIds: [], edgeIds: [edge.id] });
}

/**
 * What the start of a drag selects, before the dragged nodes are determined.
 *
 * With `selectNodesOnDrag` a selectable node follows the rules of a click, so a selected one keeps the
 * selection. Otherwise an unselected node clears the selection and is not selected itself, unless the
 * multi-selection key is held. Dragging the nodes-selection box selects nothing: do not ask.
 *
 * @param selected - what is selected now
 * @param node - the pressed node
 * @param options - the options of the flow and whether the multi-selection key is held
 */
export function selectOnDragStart(
  selected: SelectedIds,
  node: Readonly<Pick<NodeBase, 'id' | 'selectable'>>,
  options: DragSelectionOptions,
): SelectionChanges {
  const { elementsSelectable, multiSelectionActive, selectNodesOnDrag } = options;
  if (selectNodesOnDrag && isSelectable(node, elementsSelectable)) {
    return selectNode(selected, node.id, multiSelectionActive);
  }
  return multiSelectionActive || selected.nodeIds.includes(node.id) ? nothing : clearSelection(selected);
}

/**
 * The rectangle around the selected nodes, which the nodes-selection box shows. Hidden nodes count, as
 * upstream.
 *
 * @param nodes - the nodes; those that are not selected are left out
 * @returns the rectangle in flow coordinates, or a zero rectangle when no node is selected
 */
export function getSelectionBounds(nodes: Iterable<InternalNode<NodeBase>>): Rect {
  const lookup = new Map<string, InternalNode<NodeBase>>();
  for (const node of nodes) lookup.set(node.id, node);
  return getInternalNodesBounds(lookup, { filter: (node) => !!node.selected });
}
