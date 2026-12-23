/*
 * The change creators and the selection diffs.
 * Adapted from packages/system/src/changes/create.ts and utils.ts of xyflow at 510a0c407862.
 */
import type {
  AddChange,
  DataChange,
  DimensionChange,
  Dimensions,
  PositionChange,
  RemoveChange,
  ReplaceChange,
  SelectionChange,
  UpdateChange,
  XYPosition,
} from '../model/index.js';

/** The change that selects or deselects a node or an edge. */
export function selectionChange(id: string, selected: boolean): SelectionChange {
  return { id, type: 'select', selected };
}

/** The change that moves a node. */
export function positionChange(id: string, position: XYPosition): PositionChange {
  return { id, type: 'position', position };
}

/** The change that records the measured size of a node. */
export function dimensionChange(id: string, dimensions: Dimensions): DimensionChange {
  return { id, type: 'dimensions', dimensions };
}

/** The change that removes a node or an edge. */
export function removeChange(id: string): RemoveChange {
  return { id, type: 'remove' };
}

/** The change that adds a node or an edge. */
export function addChange<T extends { id: string }>(item: T): AddChange<T> {
  return { id: item.id, item, type: 'add' };
}

/** The change that puts `item` in the place of the node or edge with the same id. */
export function replaceChange<T extends { id: string }>(item: T): ReplaceChange<T> {
  return { id: item.id, item, type: 'replace' };
}

/** The change that sets some fields of a node or an edge. */
export function updateChange<T extends { id: string }>(id: string, item: Partial<T>): UpdateChange<T> {
  return { id, item, type: 'update' };
}

/** The change that replaces the `data` of a node or an edge. */
export function dataChange<Data = Record<string, unknown>>(id: string, data: Data, replace: true): DataChange<Data>;
/** The change that merges fields into the `data` of a node or an edge. */
export function dataChange<Data = Record<string, unknown>>(
  id: string,
  data: Partial<Data>,
  replace?: false,
): DataChange<Data>;
export function dataChange<Data>(id: string, data: Data | Partial<Data>, replace?: boolean): DataChange<Data> {
  // The overloads tie complete data to `replace`.
  return replace ? { id, type: 'data', data: data as Data, replace } : { id, type: 'data', data };
}

/**
 * The changes after which exactly `selectedIds` are selected.
 *
 * @param items - The nodes or the edges by id.
 * @param selectedIds - The ids to select; every other element is deselected.
 */
export function getSelectionChanges(
  items: ReadonlyMap<string, { id: string; selected?: boolean }>,
  selectedIds: ReadonlySet<string> = new Set(),
): SelectionChange[] {
  const changes: SelectionChange[] = [];
  for (const { id, selected } of items.values()) {
    const next = selectedIds.has(id);
    if ((selected ?? false) !== next) changes.push(selectionChange(id, next));
  }
  return changes;
}

/**
 * The changes that deselect the selected ones among `deselectedIds`.
 *
 * @param items - The nodes or the edges by id.
 * @param deselectedIds - The ids to deselect, or `null` for all of them.
 */
export function getDeselectionChanges(
  items: ReadonlyMap<string, { id: string; selected?: boolean }>,
  deselectedIds: ReadonlySet<string> | null = new Set(),
): SelectionChange[] {
  const changes: SelectionChange[] = [];
  for (const { id, selected } of items.values()) {
    if (selected && (deselectedIds === null || deselectedIds.has(id))) changes.push(selectionChange(id, false));
  }
  return changes;
}
