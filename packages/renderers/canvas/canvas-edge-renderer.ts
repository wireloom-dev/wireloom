import type { Edge, XYPosition } from '@wireloom/kernel';
import { edgeFlags, type EdgeLayerView, type EdgeRenderer, type EdgeScene, type FlowClock } from '@wireloom/primitives';
import type { Appearance, MarkerLook } from './appearance';
import { drawLabel, placeLabel, setColor, type LabelBox } from './label';
import { addMarker, lineEnd, markerReach, markerScale } from './marker-path';
import { watchTheme, type Theme } from './theme';

/** Rectangles in flow coordinates, four numbers each: left, top, right, bottom. */
export type Boxes = readonly number[];

/** What a renderer asks the flow it is in. Nothing here is asked for every frame of an edge. */
export interface RendererHost {
  readonly clock: FlowClock;
  /** The size of a label without a `fontSize`. */
  readonly labelFontSize: number;
  /** The edges that are on the canvas from now on. `undefined` when it goes. */
  shows(scene: EdgeScene | undefined): void;
  /** What an edge looks like. */
  look(edge: Edge): Appearance | null;
  /** The middle of the label of an edge, from the function of its path. */
  labelPosition(edge: Edge): XYPosition | undefined;
  /** An edge that is not to be seen now, because the user moves one of its ends. */
  leftOut(): string | undefined;
  /** The nodes when they are to be drawn as rectangles: first the ones with children, then the others. */
  nodes(): readonly [groups: Boxes, nodes: Boxes] | null;
}

/** Segments in one `stroke()`. A path with all curves of a large graph is far slower than many small ones. */
const BATCH = 200;

/** The animation of the stylesheet: the dashes move by this many units of the flow in this many milliseconds. */
const DASH_CYCLE = { length: 10, duration: 500 };

/**
 * Draws edges with a 2D context, in the order of the scene.
 *
 * Neighbours that look the same are one stroke, with their markers and labels behind it. So between edges of one
 * stroke a line is never above the marker or the label of an edge before it, as it could be in SVG.
 */
export class CanvasEdgeRenderer implements EdgeRenderer {
  private readonly listening = new AbortController();
  private readonly window: Partial<Window> | null;
  private readonly reducedMotion: MediaQueryList | undefined;

  private scene: EdgeScene | undefined;
  private looks: (Appearance | null)[] = [];
  private labels: (LabelBox | undefined)[] = [];
  /** Around each edge, with its width and its markers: left, top, right, bottom. */
  private boxes = new Float32Array(0);
  /** Which curves are straight. A line is cheaper, and its dashes are where SVG has them. */
  private straight = new Uint8Array(0);
  private theme: Theme;
  private view: EdgeLayerView | undefined;
  /** Listens for the moment when the window has another pixel density than this. */
  private density = 0;

  /**
   * @param canvas - the canvas, in the page
   * @param context - its context
   * @param host - the flow
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly context: CanvasRenderingContext2D,
    private readonly host: RendererHost,
  ) {
    const { signal } = this.listening;
    const { defaultView, fonts } = canvas.ownerDocument as Omit<Document, 'fonts'> & { fonts?: FontFaceSet };
    this.window = defaultView;
    this.reducedMotion = (defaultView as Partial<Window> | null)?.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.theme = watchTheme(canvas, (theme) => {
      this.theme = theme;
      this.readAgain();
    });
    this.reducedMotion?.addEventListener('change', this.request, { signal });
    // A label was measured with the font that stood in for the one of the page.
    fonts?.addEventListener('loadingdone', this.readAgain, { signal });
  }

  setScene(scene: EdgeScene): void {
    this.scene = scene;
    this.host.shows(scene);
    this.readAll(scene);
  }

  private readAll(scene: EdgeScene): void {
    const { length } = scene.edges;
    this.looks = new Array<Appearance | null>(length).fill(null);
    this.labels = new Array<LabelBox | undefined>(length);
    this.boxes = new Float32Array(length * 4);
    this.straight = new Uint8Array(scene.curves.length / 8);
    for (let edge = 0; edge < length; edge++) this.read(scene, edge);
  }

  update(edges: readonly number[]): void {
    if (!this.scene) return;
    for (const edge of edges) this.read(this.scene, edge);
  }

  draw(view: EdgeLayerView): void {
    this.view = view;
    this.paint();
  }

  /** Draws once more in the next frame, for a change that is not one of the edges or of the viewport. */
  readonly request = (): void => {
    this.host.clock.frame(this.paint, this);
  };

  destroy(): void {
    this.listening.abort();
    // A frame that was asked for before draws nothing then.
    this.view = undefined;
    this.host.shows(undefined);
  }

  /** The edge whose label is at a point, the topmost one. */
  labelAt({ x, y }: Readonly<XYPosition>): string | undefined {
    for (let edge = this.labels.length - 1; edge >= 0; edge--) {
      const box = this.labels[edge];
      if (box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return this.scene?.edges[edge]?.id;
    }
    return undefined;
  }

  private readonly readAgain = (): void => {
    if (this.scene) this.readAll(this.scene);
    this.request();
  };

  /** Reads what does not change from frame to frame. */
  private read({ edges, curves, first }: EdgeScene, index: number): void {
    const edge = edges[index];
    const look = edge ? this.host.look(edge) : null;
    this.looks[index] = look;
    if (!edge || !look) return;
    const at = look.label && this.host.labelPosition(edge);
    this.labels[index] =
      look.label && at ? placeLabel(this.context, look.label, at, this.theme, this.host.labelFontSize) : undefined;

    // The hull of the control points is around the curve.
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    const end = (first[index + 1] ?? 0) * 8;
    for (let point = (first[index] ?? 0) * 8; point < end; point += 2) {
      const x = curves[point] ?? 0;
      const y = curves[point + 1] ?? 0;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    for (let at = (first[index] ?? 0) * 8; at < end; at += 8) this.straight[at / 8] = isStraight(curves, at) ? 1 : 0;
    const width = look.width ?? this.theme.strokeWidth;
    // A pointed corner reaches up to four times half the width out of the line.
    const margin = Math.max(2 * width, markerReach(look.start, width), markerReach(look.end, width));
    this.boxes.set([left - margin, top - margin, right + margin, bottom + margin], index * 4);
  }

  private readonly paint = (): void => {
    const { canvas, context, scene, view } = this;
    if (!view) return;
    this.followDensity();
    const width = Math.round(view.width * view.dpr);
    const height = Math.round(view.height * view.dpr);
    context.setTransform(1, 0, 0, 1, 0, 0);
    // Giving a canvas a size clears it too, and makes a new one of it.
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    else context.clearRect(0, 0, width, height);
    if (!scene) return;
    const scale = view.zoom * view.dpr;
    context.setTransform(scale, 0, 0, scale, view.x * view.dpr, view.y * view.dpr);
    const left = -view.x / view.zoom;
    const top = -view.y / view.zoom;
    const visible = [left, top, left + view.width / view.zoom, top + view.height / view.zoom] as const;
    this.paintEdges(scene, visible);
    this.paintNodes(visible);
  };

  private paintEdges(scene: EdgeScene, visible: readonly [number, number, number, number]): void {
    const { context, looks, labels, boxes, straight } = this;
    const { edges, curves, first, flags } = scene;
    const [left, top, right, bottom] = visible;
    const leftOut = this.host.leftOut();
    const still = this.reducedMotion?.matches === true;
    const progress = still ? 0 : (this.host.clock.now() % DASH_CYCLE.duration) / DASH_CYCLE.duration;
    const offset = still ? 0 : DASH_CYCLE.length * (1 - progress);
    let animates = false;

    let current: Appearance | null = null;
    let segments = 0;
    /** The edges of the stroke that have more than a line. */
    const more: number[] = [];
    const flush = (): void => {
      if (!current) return;
      this.stroke(current, offset);
      if (more.length > 0) this.paintMore(scene, more);
      more.length = 0;
      segments = 0;
      current = null;
    };

    context.miterLimit = 4;
    for (let edge = 0; edge < looks.length; edge++) {
      const look = looks[edge];
      if (!look || (flags[edge] ?? 0) & edgeFlags.hidden) continue;
      const box = edge * 4;
      const label = labels[edge];
      const isOut =
        (boxes[box] ?? 0) > right ||
        (boxes[box + 2] ?? 0) < left ||
        (boxes[box + 1] ?? 0) > bottom ||
        (boxes[box + 3] ?? 0) < top;
      if (isOut && !(label && label.left < right && label.right > left && label.top < bottom && label.bottom > top)) {
        continue;
      }
      if (leftOut !== undefined && edges[edge]?.id === leftOut) continue;
      // Where faded edges cross they add up, which one stroke would not do.
      if (current && (current.key !== look.key || segments >= BATCH || look.opacity < 1)) flush();
      if (!current) context.beginPath();
      current = look;
      animates ||= look.animated;
      const end = (first[edge + 1] ?? 0) * 8;
      const begin = (first[edge] ?? 0) * 8;
      for (let at = begin; at < end; at += 8) {
        const x = curves[at] ?? 0;
        const y = curves[at + 1] ?? 0;
        // A new part would have no corner with the one before it, and would start the dashes again.
        if (at === begin || x !== curves[at - 2] || y !== curves[at - 1]) context.moveTo(x, y);
        const toX = curves[at + 6] ?? 0;
        const toY = curves[at + 7] ?? 0;
        if (straight[at / 8]) context.lineTo(toX, toY);
        else {
          context.bezierCurveTo(
            curves[at + 2] ?? 0,
            curves[at + 3] ?? 0,
            curves[at + 4] ?? 0,
            curves[at + 5] ?? 0,
            toX,
            toY,
          );
        }
        segments++;
      }
      if (look.start || look.end || label) more.push(edge);
    }
    flush();
    if (animates && !still) this.request();
  }

  private stroke(look: Appearance, offset: number): void {
    const { context, theme } = this;
    const width = look.width ?? theme.strokeWidth;
    // A context ignores a width of 0 and keeps the one before.
    if (width === 0) return;
    context.globalAlpha = look.opacity;
    setColor(context, 'strokeStyle', look.stroke, look.selected ? theme.selectedStroke : theme.stroke);
    context.lineWidth = width;
    context.lineCap = 'butt';
    context.lineJoin = 'miter';
    context.setLineDash(look.dash as number[]);
    context.lineDashOffset = look.animated ? offset : 0;
    context.stroke();
    if (look.dash.length > 0) context.setLineDash([]);
  }

  /** The markers of the edges of one stroke, and then their labels. */
  private paintMore({ curves, first }: EdgeScene, edges: readonly number[]): void {
    const { context, theme } = this;
    context.globalAlpha = 1;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    let current: MarkerLook | undefined;
    let currentScale = 0;
    const flush = (): void => {
      if (!current) return;
      if (current.filled) {
        setColor(context, 'fillStyle', current.color, theme.stroke);
        context.fill();
      }
      if (current.strokeWidth * currentScale <= 0) return;
      setColor(context, 'strokeStyle', current.color, theme.stroke);
      context.lineWidth = current.strokeWidth * currentScale;
      context.stroke();
    };
    for (const edge of edges) {
      const look = this.looks[edge];
      const from = first[edge] ?? 0;
      const to = first[edge + 1] ?? 0;
      if (!look || from === to) continue;
      const width = look.width ?? theme.strokeWidth;
      for (const atStart of [true, false]) {
        const marker = atStart ? look.start : look.end;
        if (!marker) continue;
        const scale = markerScale(marker, width);
        if (!current || scale !== currentScale || !samePaint(marker, current)) {
          flush();
          context.beginPath();
          current = marker;
          currentScale = scale;
        }
        addMarker(context, marker, lineEnd(curves, from, to, atStart), atStart, width);
      }
    }
    flush();
    for (const edge of edges) {
      const label = this.labels[edge];
      if (label) drawLabel(context, label, theme);
    }
  }

  /** The nodes as rectangles, in the colours of the theme. */
  private paintNodes([left, top, right, bottom]: readonly [number, number, number, number]): void {
    const boxes = this.host.nodes();
    if (!boxes) return;
    const { context, theme } = this;
    context.globalAlpha = 1;
    context.lineJoin = 'miter';
    context.strokeStyle = theme.nodeBorder;
    context.lineWidth = theme.nodeBorderWidth;
    for (const [index, list] of boxes.entries()) {
      context.beginPath();
      for (let at = 0; at < list.length; at += 4) {
        const x = list[at] ?? 0;
        const y = list[at + 1] ?? 0;
        const x2 = list[at + 2] ?? 0;
        const y2 = list[at + 3] ?? 0;
        if (x <= right && x2 >= left && y <= bottom && y2 >= top) context.rect(x, y, x2 - x, y2 - y);
      }
      context.fillStyle = index === 0 ? theme.group : theme.node;
      context.fill();
      if (theme.nodeBorderWidth > 0) context.stroke();
    }
  }

  /** Draws again when the window moves to a screen with other pixels, which changes nothing else in the flow. */
  private followDensity(): void {
    const density = this.window?.devicePixelRatio ?? 1;
    if (density === this.density) return;
    this.density = density;
    this.window?.matchMedia?.(`(resolution: ${String(density)}dppx)`).addEventListener(
      'change',
      () => {
        if (this.view) this.view = { ...this.view, dpr: this.window?.devicePixelRatio ?? 1 };
        this.request();
      },
      { once: true, signal: this.listening.signal },
    );
  }
}

/** Whether a curve is a line as the kernel writes one: with its control points at the thirds. */
const isStraight = (curves: Float32Array, at: number): boolean =>
  [at, at + 1].every((axis) => {
    const start = curves[axis] ?? 0;
    const end = curves[axis + 6] ?? 0;
    // Nobody sees a hundredth of a pixel, and a `Float32Array` has no more for large numbers.
    return (
      Math.abs(3 * (curves[axis + 2] ?? 0) - 2 * start - end) < 0.05 &&
      Math.abs(3 * (curves[axis + 4] ?? 0) - start - 2 * end) < 0.05
    );
  });

const samePaint = (a: MarkerLook, b: MarkerLook): boolean =>
  a === b || (a.color === b.color && a.filled === b.filled && a.strokeWidth === b.strokeWidth);
