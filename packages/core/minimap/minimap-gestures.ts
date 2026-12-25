import { untracked } from '@angular/core';
import { panByMiniMap, zoomByMiniMap, type MiniMapMoveOptions, type Viewport } from '@wireloom/kernel';
import {
  gesturePriorities,
  type FlowGesture,
  type FlowPart,
  type FlowTarget,
  type GestureClaim,
  type GestureSession,
  type InputPipeline,
  type PointerSample,
  type Unregister,
  type ViewportState,
  type WheelSample,
} from '@wireloom/primitives';

/** The name of the part a node of a minimap is, a `custom` one with the id of the node. */
export const MINIMAP_NODE = 'wl-minimap-node';

/**
 * The id of the node whose shape a part is.
 *
 * @param part - what the pointer is on
 */
export function minimapNodeOf(part: FlowPart): string | undefined {
  return part.kind === 'custom' && part.name === MINIMAP_NODE ? part.id : undefined;
}

/** A minimap, as far as a gesture on it needs to know it. */
export interface MiniMapControl {
  /** Whether an event is about this minimap and not about another one of the flow. */
  owns(event: Event): boolean;
  /** Whether the wheel zooms. */
  zoomable(): boolean;
  /** Its scale and its options, and the limits of the flow. */
  moveOptions(): MiniMapMoveOptions;
}

type Minimaps = ReadonlySet<MiniMapControl>;

function minimapAt(minimaps: Minimaps, target: FlowTarget, event: Event): MiniMapControl | undefined {
  if (target.part.kind !== 'minimap' && minimapNodeOf(target.part) === undefined) return undefined;
  return [...minimaps].find((minimap) => minimap.owns(event));
}

/** A drag on a minimap moves the viewport. */
export class MiniMapPan implements FlowGesture {
  readonly name = 'minimap-pan';
  readonly priority = gesturePriorities['minimap-pan'];
  readonly alongside = ['minimap-zoom'];

  constructor(
    private readonly viewport: ViewportState,
    private readonly minimaps: Minimaps,
  ) {}

  recognize(down: PointerSample): GestureClaim | null {
    // The presses d3-zoom takes, which upstream uses here with its defaults.
    if (down.button !== 0 || down.modifiers.control) return null;
    const minimap = minimapAt(this.minimaps, down.target, down.event);
    // Any movement is a drag, and a press without one stays a click.
    return minimap ? { threshold: { distance: 0 }, start: () => this.session(minimap, down) } : null;
  }

  private session(minimap: MiniMapControl, down: PointerSample): GestureSession {
    const { viewport } = this;
    const movement = viewport.beginMovement(down.event);
    let from = down.container;
    // A controlled flow goes on showing the old viewport until the application has answered. The steps of the
    // drag add up all the same.
    let proposal: { readonly viewport: Viewport; readonly shown: Viewport } | undefined;
    return {
      move: ({ container, event }) => {
        const delta = { x: container.x - from.x, y: container.y - from.y };
        from = container;
        const shown = untracked(viewport.viewport);
        const before = proposal?.shown === shown ? proposal.viewport : shown;
        const next = panByMiniMap(before, delta, minimap.moveOptions());
        if (next === before) return;
        movement.update(next, event);
        proposal = { viewport: next, shown: untracked(viewport.viewport) };
      },
      end: ({ event }) => {
        movement.end(event);
      },
      // As the pan of the canvas: what has been moved stays where it is.
      cancel: () => {
        movement.end(null);
      },
    };
  }
}

/** The wheel over a minimap zooms the viewport around its centre, or does nothing. The page never scrolls or zooms. */
export class MiniMapZoom implements FlowGesture {
  readonly name = 'minimap-zoom';
  readonly priority = gesturePriorities['minimap-zoom'];

  constructor(
    private readonly viewport: ViewportState,
    private readonly minimaps: Minimaps,
    private readonly isMac: boolean,
  ) {}

  wheel(sample: WheelSample): boolean {
    const minimap = minimapAt(this.minimaps, sample.target, sample.event);
    if (!minimap) return false;
    // Whatever comes of it, as d3-zoom does upstream, which listens on the minimap in any case.
    sample.preventDefault();
    if (!minimap.zoomable()) return true;
    const before = untracked(this.viewport.viewport);
    const next = zoomByMiniMap(before, sample, minimap.moveOptions(), this.isMac);
    if (next !== before) {
      const movement = this.viewport.beginMovement(sample.event);
      movement.update(next, sample.event);
      movement.end(sample.event);
    }
    return true;
  }
}

interface Shared {
  readonly minimaps: Set<MiniMapControl>;
  readonly remove: Unregister;
}

/** The gestures by flow and name. A pipeline has one gesture of a name, so several minimaps share it. */
const shared = new WeakMap<InputPipeline, Map<string, Shared>>();

/**
 * Lets a gesture work on a minimap. The gesture is registered with the first minimap and goes with the last.
 *
 * @param input - the pipeline of the flow
 * @param name - the name of the gesture
 * @param minimap - the minimap
 * @param create - makes the gesture for the minimaps in the set, which changes while it lives
 */
export function addMiniMapGesture(
  input: InputPipeline,
  name: 'minimap-pan' | 'minimap-zoom',
  minimap: MiniMapControl,
  create: (minimaps: Minimaps) => FlowGesture,
): Unregister {
  const gestures = shared.get(input) ?? new Map<string, Shared>();
  shared.set(input, gestures);
  let gesture = gestures.get(name);
  if (!gesture) {
    const minimaps = new Set<MiniMapControl>();
    gesture = { minimaps, remove: input.addGesture(create(minimaps)) };
    gestures.set(name, gesture);
  }
  const { minimaps, remove } = gesture;
  minimaps.add(minimap);
  return () => {
    if (!minimaps.delete(minimap) || minimaps.size > 0) return;
    gestures.delete(name);
    remove();
  };
}
