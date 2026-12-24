/** What an element is hung on: the parent of a node, the two nodes of an edge. */
export interface Hung {
  readonly on: readonly string[];
}

/** What a flow shows of a document. */
export interface Visible {
  readonly nodes: ReadonlySet<string>;
  /** The nodes among them that are shown without their parent, because they are inside of themselves. */
  readonly loose: ReadonlySet<string>;
  readonly edges: ReadonlySet<string>;
}

/**
 * What a flow shows of a document. It depends on the document alone, so everybody sees the same:
 *
 * - A child without its parent is not shown, and neither is an edge without its nodes: whoever has deleted the node has
 *   deleted what hangs on it, also what somebody else has hung on it at the same moment. It stays in the document and
 *   is there again when the node is, after an undo.
 * - Two people can put two nodes into each other. Then the one with the first id is shown without its parent.
 *
 * @param nodes - the nodes of the document that are in order
 * @param edges - the edges of the document that are in order
 */
export function visibleOf(nodes: ReadonlyMap<string, Hung>, edges: ReadonlyMap<string, Hung>): Visible {
  const known = new Map<string, boolean>();
  const loose = new Set<string>();
  for (const id of nodes.keys()) {
    const path = new Set<string>();
    let at: string | undefined = id;
    while (at !== undefined && !path.has(at) && !known.has(at) && nodes.has(at)) {
      path.add(at);
      at = nodes.get(at)?.on[0];
    }
    if (at !== undefined && path.has(at)) {
      const ids = [...path];
      loose.add(ids.slice(ids.indexOf(at)).reduce((one, other) => (one < other ? one : other)));
    }
    const isShown = at === undefined || path.has(at) || (known.get(at) ?? false);
    for (const passed of path) known.set(passed, isShown);
  }
  const shown = new Set([...nodes.keys()].filter((id) => known.get(id)));
  return {
    nodes: shown,
    loose,
    edges: new Set([...edges].filter(([, { on }]) => on.every((id) => shown.has(id))).map(([id]) => id)),
  };
}
