import {
  changeParent,
  isCoordinateExtent,
  resolveNodeGeometry,
  toInternalNode,
  type CoordinateExtent,
  type Dimensions,
  type InternalNode,
  type Node,
  type NodeGeometry,
  type NodeOrigin,
} from '@wireloom/kernel';
import { without } from './marks';

/** What of the flow decides where a node is. */
export interface PlacementOptions {
  readonly nodeOrigin: NodeOrigin;
  readonly nodeExtent: CoordinateExtent;
  /** The size of a node whose object does not say it. */
  readonly measured: (id: string) => Dimensions | undefined;
}

/**
 * Where the nodes of a list are. The state of the flow knows it for the nodes it has; this is for the ones it is about
 * to get.
 */
export class Placement {
  private readonly nodes: ReadonlyMap<string, Node>;
  private readonly known = new Map<string, NodeGeometry | undefined>();

  constructor(
    nodes: readonly Node[],
    readonly options: PlacementOptions,
  ) {
    this.nodes = new Map(nodes.map((node) => [node.id, node]));
  }

  geometry(id: string): NodeGeometry | undefined {
    if (this.known.has(id)) return this.known.get(id);
    // For nodes that are each other's parent.
    this.known.set(id, undefined);
    const node = this.sized(id);
    if (!node) return undefined;
    const parent = node.parentId === undefined ? undefined : this.geometry(node.parentId);
    const geometry = resolveNodeGeometry(node, parent, {
      ...this.options,
      elevateNodesOnSelect: false,
      zIndexMode: 'basic',
    });
    this.known.set(id, geometry);
    return geometry;
  }

  /**
   * A node with another parent, in the same place on the screen.
   *
   * @param parentId - the new parent; without one the node loses what ties it to a parent
   */
  reparent(node: Node, parentId: string | undefined): Node {
    const lookup = new Map([node.id, parentId].flatMap((id) => this.entry(id)));
    const moved = changeParent(node, parentId, lookup, this.options.nodeOrigin);
    // An extent is seen from the parent.
    if (isCoordinateExtent(moved.extent)) {
      const from = this.corner(node.parentId);
      const to = this.corner(parentId);
      const [[left, top], [right, bottom]] = moved.extent;
      const [x, y] = [from.x - to.x, from.y - to.y];
      return {
        ...moved,
        extent: [
          [left + x, top + y],
          [right + x, bottom + y],
        ],
      };
    }
    return parentId === undefined ? untied(moved) : moved;
  }

  private corner(id: string | undefined) {
    return (id === undefined ? undefined : this.geometry(id))?.positionAbsolute ?? { x: 0, y: 0 };
  }

  private entry(id: string | undefined): [string, InternalNode][] {
    const node = id === undefined ? undefined : this.sized(id);
    const geometry = node && this.geometry(node.id);
    return node && geometry ? [[node.id, toInternalNode(node, geometry)]] : [];
  }

  private sized(id: string): Node | undefined {
    const node = this.nodes.get(id);
    if (!node || node.measured?.width !== undefined) return node;
    const measured = this.options.measured(id);
    return measured ? { ...node, measured } : node;
  }
}

/** A node that no longer has to stay in its parent, nor makes it grow. */
export const untied = (node: Node): Node =>
  without(node, 'expandParent', ...(node.extent === 'parent' ? (['extent'] as const) : []));
