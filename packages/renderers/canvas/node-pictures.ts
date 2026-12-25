import { DestroyRef, afterRenderEffect, computed, effect, inject, signal, untracked, type Signal } from '@angular/core';
import { rectToRendererRect, type Box, type Node } from '@wireloom/kernel';
import { injectFlowRuntime, type Unregister } from '@wireloom/primitives';
import type { NodeLevelOfDetail } from './canvas-edge-layer-options';
import type { CanvasFlow } from './canvas-flow';

/** What is drawn for a node without an element. */
export interface NodePicture {
  /** Where it is, in flow coordinates. `undefined` while the node is hidden. */
  bounds?: Readonly<Box> | undefined;
  /** Whether other nodes are inside of it. */
  isGroup: boolean;
  isSelected: boolean;
  label?: string | undefined;
}

interface Entry extends NodePicture {
  end?: Unregister;
  /** An element that is there all the same, and is hidden. */
  element?: HTMLElement | undefined;
}

/** As many selected nodes keep their element. More are for a glance, not for work on one of them. */
const SELECTED = 100;

/** As many nodes in view get their element back in one frame. */
const SLICE = 8;

/**
 * As many of the others do at once, when nothing has moved for so many frames. With thousands of elements in the page
 * a frame in which a few more come takes as long as one in which many do, so they come in few frames that nobody sees.
 */
const OUT_OF_VIEW = 100;
const PAUSE = 3;

/**
 * The nodes that are drawn instead of having an element, because the zoom is below the level of detail.
 *
 * All of them give their element away at once. They get it back in slices, first the ones in view and then the others
 * while nobody moves anything, and each is a picture until its element is there. What is known about a node stays in
 * the state of the flow.
 */
export class NodePictures {
  private readonly runtime = injectFlowRuntime();
  private readonly pictures = new Map<string, Entry>();
  /** Whether something has changed since the pictures were painted. */
  private isStale = false;

  /** Where the viewport was in the last frame of a return, and for how many frames nothing has moved. */
  private place: unknown;
  private calm = 0;

  /** Takes back the frame for the next slice. */
  private cancel: Unregister | undefined;

  /** The nodes that have their element back. `null` when all have, or never gave it away. */
  private readonly returned = signal<{ readonly ids: ReadonlySet<string> } | null>(null);

  /** The nodes that keep their element at every zoom. */
  private readonly kept = computed(
    (): ReadonlySet<string> => {
      const { connection, interaction, nodes, options, selection, spatial } = this.runtime;
      const kept = new Set<string | undefined>([this.flow.focusedNode()]);
      const selected = selection.nodeIds();
      // While the rectangle grows, a node would come and go with each step.
      if (selected.length <= SELECTED && !interaction.selecting()) for (const id of selected) kept.add(id);
      const running = connection.connection();
      if (running.inProgress) {
        // A connection begins and ends at handles that are in the page. The ones ahead have to come in time.
        kept.add(running.fromNode.id);
        const radius = 2 * options.get('connectionRadius')();
        for (const { nodeId } of spatial.handlesNear(running.to, radius)) kept.add(nodeId);
      }
      if (!nodes.nodesInitialized()) for (const id of nodes.ids()) if (!nodes.measured(id)) kept.add(id);
      kept.delete(undefined);
      return kept as Set<string>;
    },
    { equal: (a, b) => a.size === b.size && [...a].every((id) => b.has(id)) },
  );

  private readonly keptInOrder = computed(() => {
    const kept = this.kept();
    return kept.size > 0 ? this.runtime.nodes.ids().filter((id) => kept.has(id)) : [];
  });

  /**
   * @param flow - the flow and its canvas
   * @param detail - what the application asked for
   */
  constructor(
    private readonly flow: CanvasFlow,
    private readonly detail: NodeLevelOfDetail,
  ) {
    const { interaction, spatial } = this.runtime;
    const filter = (ids: Signal<readonly string[]>): readonly string[] => {
      const returned = this.returned();
      if (!returned) return ids();
      // What is in view does not matter then, and asking for it costs more than painting it.
      return returned.ids.size === 0 ? this.keptInOrder() : ids().filter((id) => this.hasElement(id));
    };
    spatial.nodeFilter.set(filter);
    inject(DestroyRef).onDestroy(() => this.cancel?.());
    // Before the templates, so the elements go in the same pass.
    effect(() => {
      const isFar = flow.isFar();
      const hasCanvas = flow.hasCanvas();
      // The node under the pointer would go as well.
      const isDragging = interaction.dragging();
      untracked(() => {
        if (!hasCanvas) this.returned.set(null);
        else if (!isFar) this.next();
        else if (!isDragging) this.returned.set({ ids: new Set() });
      });
    });
    // Behind them, so there is no moment without the one or the other.
    afterRenderEffect(() => {
      // An export puts another filter there for a while, to have the elements of all nodes. Then none is a picture.
      const returned = spatial.nodeFilter() === filter ? this.returned() : null;
      if (returned) {
        this.kept();
        this.runtime.nodes.ids();
      }
      untracked(() => {
        if (returned || this.pictures.size > 0) this.replace(returned !== null);
      });
    });
  }

  /** What there is to draw now, in the order of the nodes. */
  take(): Iterable<NodePicture> {
    this.isStale = false;
    return this.pictures.values();
  }

  /** Whether a node is a picture now. */
  has(id: string): boolean {
    return this.pictures.has(id);
  }

  private hasElement(id: string): boolean {
    return this.returned()?.ids.has(id) !== false || this.kept().has(id);
  }

  /** Asks for a frame in which the next slice comes back. */
  private next(): void {
    if (this.returned()) this.cancel = this.runtime.clock.frame(this.bringBack, this.returned);
  }

  private readonly bringBack = (): void => {
    const returned = this.returned();
    if (!returned || this.flow.isFar()) return;
    const { interaction, nodes, options, spatial, viewport } = this.runtime;
    const place = viewport.viewport();
    const view = rectToRendererRect({ x: 0, y: 0, ...viewport.size() }, [place.x, place.y, place.zoom]);
    const isCalm = place === this.place && interaction.active().length === 0;
    this.place = place;
    this.calm = isCalm ? this.calm + 1 : 0;

    const ids = new Set(returned.ids);
    const add = (from: readonly string[], count: number): boolean => {
      const end = ids.size + count;
      for (const id of from) if (ids.size < end) ids.add(id);
      return ids.size === end;
    };
    const isCulling = options.get('onlyRenderVisibleElements')();
    let isMore = add(spatial.nodesIn(view, true), SLICE) || !isCulling;
    if (!isCulling && ids.size === returned.ids.size && this.calm >= PAUSE) {
      this.calm = 0;
      isMore = add(nodes.ids(), OUT_OF_VIEW);
    }
    if (!isMore) this.returned.set(null);
    else if (ids.size > returned.ids.size) this.returned.set({ ids });
    this.next();
  };

  /** Makes the pictures of the nodes without an element, takes away those of the others, and paints. */
  private replace(some: boolean): void {
    const { nodes, writer } = this.runtime;
    this.isStale = true;
    for (const [id, picture] of this.pictures) {
      if (some && !this.hasElement(id) && nodes.node(id)) continue;
      picture.end?.();
      if (picture.element) picture.element.style.visibility = '';
      this.pictures.delete(id);
    }
    for (const id of some ? nodes.ids() : []) {
      if (this.pictures.has(id) || this.hasElement(id)) continue;
      const picture: Entry = { isGroup: false, isSelected: false };
      this.pictures.set(id, picture);
      picture.end = writer.write('node', id, () => {
        this.read(id, picture);
      });
    }
    this.flow.paint();
  }

  private read(id: string, picture: Entry): void {
    const { clock, elements, nodes } = this.runtime;
    const node = nodes.node(id);
    picture.bounds = node?.hidden ? undefined : nodes.geometry(id)?.bounds;
    picture.isGroup = nodes.children(id).length > 0;
    picture.isSelected = node?.selected === true;
    picture.label = node && (this.detail.label ?? labelOf)(node);
    // A node of a template, or of a list that does not ask which nodes to render.
    picture.element = (elements.elementOf('node', id) as HTMLElement | null) ?? undefined;
    if (picture.element) picture.element.style.visibility = 'hidden';
    if (this.isStale) return;
    this.isStale = true;
    // An edge that has moved with it may have painted everything by then.
    clock.frame(() => {
      if (this.isStale) this.flow.paint();
    }, this);
  }
}

const labelOf = ({ data }: Node): string | undefined => {
  const label = (data as { label?: unknown } | undefined)?.label;
  return typeof label === 'string' ? label : undefined;
};
