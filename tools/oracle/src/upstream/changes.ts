/**
 * Upstream reference for change lists. `applyNodeChanges` and `applyEdgeChanges` take a changeset:
 * build it inside the `theirs` function with `new NodeChangeset(list)`.
 */
export {
  EdgeChangeset,
  NodeChangeset,
  addChange,
  applyEdgeChange,
  applyEdgeChanges,
  applyNodeChanges,
  dataChange,
  dimensionChange,
  getDeselectionChanges,
  getSelectionChanges,
  positionChange,
  removeChange,
  replaceChange,
  selectionChange,
  updateChange,
} from '@xyflow/system';
