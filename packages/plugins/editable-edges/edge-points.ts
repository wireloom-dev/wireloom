import { DestroyRef, computed, inject, signal, untracked, type Signal } from '@angular/core';
import {
  defaults,
  edgePaths,
  snapPosition,
  type Edge,
  type EdgePathFn,
  type EdgeEndpoints,
  type TransactionChanges,
  type TransactionMeta,
  type XYPosition,
} from '@wireloom/kernel';
import { EDGE_PATHS, injectExtensions, injectFlowRuntime, type EdgePathMap } from '@wireloom/primitives';
import { englishLabels, type EdgePointLabels } from './labels';
import { insertPoint, middleOf, movePoint, nearestOn, piecesOf, removePoint, widestGap, type Points } from './points';
import { orderOf, slotOf, type EdgeSlot, type PlacedSlot, type Slot } from './slots';

/** The name of the gesture. */
export const gestureName = 'edge-point';

/** What the directive says. */
export interface EdgePointSettings {
  readonly enabled: Signal<boolean>;
  readonly types: Signal<readonly string[]>;
  readonly canEdit: Signal<((edge: Edge) => boolean) | undefined>;
  readonly labels: Signal<Partial<EdgePointLabels>>;
}

/** The edge whose controls are shown. */
export interface ShownEdge {
  readonly edge: Edge;
  readonly slots: readonly PlacedSlot[];
}

/** The control points of the edges of one flow: who may change them, what is shown of them, and every write. */
export class EdgePoints {
  private readonly runtime = injectFlowRuntime();
  private readonly paths = Object.assign({}, edgePaths, ...injectExtensions(EDGE_PATHS)) as EdgePathMap;
  /** The control with the focus. */
  private focused: EdgeSlot | null = null;

  /** The control that shall get the focus, once it is there. */
  readonly wanted = signal<{ readonly order: number } | null>(null);
  readonly labels = computed((): EdgePointLabels => ({ ...englishLabels, ...this.settings.labels() }));
  /** Whether the controls can be reached with the keyboard. */
  readonly focusable = computed(() => !this.runtime.options.get('disableKeyboardA11y')());
  readonly flowId = this.runtime.options.get('id');

  /** The one edge that is selected, when it can be edited. With several there would be no end of controls. */
  readonly shown = computed((): ShownEdge | null => {
    const { edges, interaction } = this.runtime;
    const [id, another] = edges.selectedIds();
    // While an end is moved, the connection line stands for the edge.
    if (id === undefined || another !== undefined || interaction.active().includes('reconnect')) return null;
    const edge = this.editable(id);
    const pieces = edge && this.pieces(edge);
    if (!pieces) return null;
    const points = this.pointsOf(edge);
    const slots = pieces.flatMap((piece, index): PlacedSlot[] => {
      const point = points[index];
      const add: PlacedSlot = { kind: 'add', index, at: middleOf(piece) };
      return point ? [add, { kind: 'point', index, at: point }] : [add];
    });
    return { edge, slots };
  });

  constructor(private readonly settings: EdgePointSettings) {
    const stop = this.runtime.input.onFocus((sample) => {
      this.focused = slotOf(sample?.target.part);
      // Not when the focus only gets lost: the control that had it is removed before the next one is asked.
      if (sample) this.wanted.set(null);
    });
    inject(DestroyRef).onDestroy(stop);
  }

  /** Whether the points of an edge are the ones of this plugin, by its type. */
  readonly isShaped = (edge: Edge): boolean => this.settings.types().includes(edge.type ?? 'default');

  /** The edge, when it may be edited now. */
  editable(id: string): Edge | undefined {
    const { edges, options } = this.runtime;
    const edge = edges.edge(id);
    const isEditable =
      edge &&
      this.settings.enabled() &&
      this.isShaped(edge) &&
      !edge.hidden &&
      (edge.selectable ?? options.get('elementsSelectable')()) &&
      // An edge a template declares takes its points from there.
      edges.arrayConnected() &&
      (this.settings.canEdit()?.(edge) ?? true);
    return isEditable ? edge : undefined;
  }

  pointsOf(edge: Edge | undefined): Points {
    return edge?.pathOptions?.points ?? [];
  }

  /**
   * Adds a control point.
   *
   * @param id - the edge
   * @param index - the place among the others; without it the one that fits to `position`
   * @param position - where it goes; without it the middle of the line there
   * @returns its index, `null` when the edge may not be edited or there is no such place
   */
  add(id: string, index?: number, position?: Readonly<XYPosition>): number | null {
    return untracked(() => {
      const edge = this.editable(id);
      const ends = this.runtime.edges.endpoints(id);
      const pieces = edge && this.pieces(edge);
      if (!edge || !ends || !pieces) return null;
      const points = this.pointsOf(edge);
      const place = index ?? (position ? nearestOn(pieces, position).index : widestGap(ends, points));
      const piece = pieces[place];
      if (piece === undefined) return null;
      const point = position ? { x: position.x, y: position.y } : this.snap(middleOf(piece));
      this.commit(edge, insertPoint(points, place, point), 'add edge point');
      this.refocus(id, { kind: 'point', index: place });
      return place;
    });
  }

  /** Adds a control point on the line, where it is nearest to a position. */
  addNear(id: string, position: Readonly<XYPosition>): void {
    const edge = untracked(() => this.editable(id));
    const pieces = edge && untracked(() => this.pieces(edge));
    if (!pieces) return;
    const { index, at } = nearestOn(pieces, position);
    this.add(id, index, this.snap(at));
  }

  /** Moves a control point. Returns `false` when there is none, or the edge may not be edited. */
  move(id: string, index: number, { x, y }: Readonly<XYPosition>, label = 'move edge point'): boolean {
    return untracked(() => {
      const edge = this.editable(id);
      const points = this.pointsOf(edge);
      if (!edge || !points[index]) return false;
      this.commit(edge, movePoint(points, index, { x, y }), label);
      return true;
    });
  }

  /** Moves a control point as an arrow key does: by a step of the grid, or by 5, and four times as far with Shift. */
  step({ edge: id, index }: EdgeSlot, key: string, far: boolean): XYPosition | null {
    return untracked(() => {
      const { options } = this.runtime;
      const point = this.pointsOf(this.runtime.edges.edge(id))[index];
      const direction = defaults.arrowKeyDiffs[key];
      if (!point || !direction) return null;
      const factor = far ? defaults.arrowKeyShiftFactor : 1;
      const [width, height] = options.get('snapToGrid')()
        ? options.get('snapGrid')()
        : [defaults.arrowKeyStep, defaults.arrowKeyStep];
      return this.snap({
        x: point.x + direction.x * width * factor,
        y: point.y + direction.y * height * factor,
      });
    });
  }

  /** Removes a control point. Returns `false` when there is none, or the edge may not be edited. */
  remove(id: string, index: number): boolean {
    return untracked(() => {
      const edge = this.editable(id);
      const points = this.pointsOf(edge);
      if (!edge || !points[index]) return false;
      this.commit(edge, removePoint(points, index), 'remove edge point');
      const left = Math.min(index, points.length - 2);
      this.refocus(id, left < 0 ? { kind: 'add', index: 0 } : { kind: 'point', index: left });
      return true;
    });
  }

  /** Takes the focus to the controls of an edge, and selects it, because only then it has some. */
  focus(id: string): boolean {
    return untracked(() => {
      const edge = this.editable(id);
      if (!edge) return false;
      const { selection } = this.runtime;
      const selected = selection.edgeIds();
      if (selected.length !== 1 || selected[0] !== id) selection.replace({ edges: [id] });
      this.want({ kind: this.pointsOf(edge).length > 0 ? 'point' : 'add', index: 0 });
      return true;
    });
  }

  /** Moves the focus along when it is on a control of the edge: the controls have changed under it. */
  refocus(id: string, slot: Slot): void {
    if (this.focused?.edge === id) this.want(slot);
  }

  /** The changes that give an edge other control points. */
  changes(edge: Edge, points: Points): Partial<TransactionChanges> {
    return this.optionsChange(edge, { ...edge.pathOptions, points });
  }

  optionsChange({ id }: Edge, pathOptions: NonNullable<Edge['pathOptions']>): Partial<TransactionChanges> {
    return { edgeChanges: [{ id, type: 'update', item: { pathOptions } }] };
  }

  /** Moves a point to the grid, when the flow has one. */
  snap(point: Readonly<XYPosition>): XYPosition {
    const { options } = this.runtime;
    return untracked(options.get('snapToGrid'))
      ? snapPosition(point, untracked(options.get('snapGrid')))
      : { ...point };
  }

  private want(slot: Slot): void {
    this.wanted.set({ order: orderOf(slot) });
  }

  private commit(edge: Edge, points: Points, label: string): void {
    const { transactions } = this.runtime;
    const meta: Partial<TransactionMeta> = transactions.openMeta() ?? { origin: 'user', label };
    transactions.commit(this.changes(edge, points), meta);
  }

  /** The line of an edge between its control points, nothing while it has no ends. */
  private pieces(edge: Edge): readonly string[] | undefined {
    const ends = this.runtime.edges.endpoints(edge.id);
    return ends && piecesOf(this.path(edge, ends), ends, this.pointsOf(edge));
  }

  private path(edge: Edge, ends: EdgeEndpoints): string {
    const { type = 'default' } = edge;
    const own: EdgePathFn | undefined = Object.hasOwn(this.paths, type) ? this.paths[type] : undefined;
    return (own ?? edgePaths.default)({ ...edge.pathOptions, ...ends })[0];
  }
}
