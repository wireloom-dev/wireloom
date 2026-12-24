import type { FlowPart, FlowPartKind, FlowTarget, InteractionBoundary } from '../types';

/** A target of the default registry. It also knows the parts around the one that was hit. */
export interface ResolvedTarget extends FlowTarget {
  /** Every registered part between the hit element and the flow, the innermost first. */
  readonly parts: readonly FlowPart[];
}

/** What a walk from the hit element to the root of the flow has found. */
export interface TargetFindings {
  readonly parts: readonly FlowPart[];
  readonly boundaries: ReadonlySet<InteractionBoundary>;
  readonly inDragHandle: boolean;
  readonly editable: boolean;
  readonly matches: (selector: string) => boolean;
}

/**
 * The boundaries a part has by itself. Upstream writes the classes `nodrag` and `nopan` on these
 * elements for the same reason: a press on them means something else than a drag of what is behind.
 */
export const impliedBoundaries: Partial<Record<FlowPartKind, readonly InteractionBoundary[]>> = {
  handle: ['nodrag', 'nopan'],
  'reconnect-anchor': ['nodrag', 'nopan'],
  'resize-control': ['nodrag', 'nopan'],
  edge: ['nopan'],
  'nodes-selection': ['nopan'],
};

/** The node or edge a part belongs to, as far as the part itself says it. */
export function ownerOf(part: FlowPart): FlowTarget['owner'] {
  switch (part.kind) {
    case 'node':
    case 'edge':
      return { kind: part.kind, id: part.id };
    case 'drag-handle':
      return { kind: 'node', id: part.id };
    case 'handle':
    case 'resize-control':
      return { kind: 'node', id: part.nodeId };
    case 'reconnect-anchor':
      return { kind: 'edge', id: part.edgeId };
    default:
      return null;
  }
}

/** Builds the target, with the fields a session of the kernel reads. */
export function createTarget({ parts, boundaries, ...rest }: TargetFindings): ResolvedTarget {
  const owner = parts.reduce<FlowTarget['owner']>((found, part) => found ?? ownerOf(part), null);
  const handle = parts.find((part) => part.kind === 'handle');
  return {
    ...rest,
    parts,
    part: parts[0] ?? { kind: 'root' },
    owner,
    boundaries,
    ...(owner?.kind === 'node' && { nodeId: owner.id }),
    ...(owner?.kind === 'edge' && { edgeId: owner.id }),
    ...(handle && { handle: { nodeId: handle.nodeId, handleId: handle.handleId, type: handle.type } }),
    noDrag: boundaries.has('nodrag'),
    noPan: boundaries.has('nopan'),
    noWheel: boundaries.has('nowheel'),
    noKey: boundaries.has('nokey'),
  };
}

/** Nothing of the flow. */
export const nothing: ResolvedTarget = createTarget({
  parts: [],
  boundaries: new Set(),
  inDragHandle: false,
  editable: false,
  matches: () => false,
});

/** The parts of a target, the innermost first. A target a test made knows the part and its owner only. */
export function partsOf(target: FlowTarget): readonly FlowPart[] {
  const { parts } = target as Partial<ResolvedTarget>;
  return parts && parts.length > 0 ? parts : reportedParts(target);
}

/** The parts a click is reported for: what was hit, and the node or edge it belongs to. */
export function reportedParts({ part, owner }: FlowTarget): readonly FlowPart[] {
  return owner && owner.kind !== part.kind ? [part, owner] : [part];
}

/** Equal for equal parts. A part is made anew for each sample, so identity says nothing. */
export function partKey(part: FlowPart): string {
  return JSON.stringify(part);
}
