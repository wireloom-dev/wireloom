import type { Edge, XYPosition } from '@wireloom/kernel';
import { edgeFlags, type EdgeLayerView, type EdgeRenderer, type EdgeScene, type FlowClock } from '@wireloom/primitives';
import type { Appearance, MarkerLook } from './appearance';
import { drawLabel, placeLabel, setColor, setFont, type LabelBox } from './label';
import type { NodePicture } from './node-pictures';
import { addMarker, markerReach, markerScale, placeMarker } from './marker-path';
import { watchTheme, type Theme } from './theme';

/** What a renderer asks the flow it is in. Nothing here is asked for every frame of an edge. */
export interface RendererHost {
  /** The frames of the flow. */
  readonly clock: FlowClock;
  /** The size of a label without a `fontSize`. */
  readonly labelFontSize: number;
  /** The edges that are on the canvas from now on. `undefined` when it goes. */
  shows(scene: EdgeScene | undefined): void;
  /** An edge of the scene reacts to a pointer in an area as wide as this. */
  reacts(width: number): void;
  /** What an edge looks like. */
  look(edge: Edge): Appearance | null;
  /** The middle of the label of an edge, from the function of its path. */
  labelPosition(edge: Edge): XYPosition | undefined;
  /** Whether the graphics card may draw. */
  usesWebgl(): boolean;
  /** An edge that is not to be seen now, because the user moves one of its ends. */
  leftOut(): string | undefined;
  /** The nodes that are drawn here, because they have no element now. */
  nodes(): Iterable<NodePicture>;
}

/** The part of the flow that can be seen: left, top, right, bottom. */
type Visible = readonly [number, number, number, number];

/** Whether something of a rectangle can be seen. */
export const isIn = ([left, top, right, bottom]: Visible, x = 0, y = 0, x2 = 0, y2 = 0): boolean =>
  x <= right && x2 >= left && y <= bottom && y2 >= top;

/** Segments in one `stroke()`. A path with all curves of a large graph is far slower than many small ones. */
const BATCH = 200;

/** The size of the text in a node of the kit, in units of the flow. */
const NODE_FONT_SIZE = 12;

/** A text with letters smaller than this, in pixels of the screen, is not drawn. Nobody can read it. */
const LEGIBLE = 3;

/** The border of a selected node is at least as wide as this, in pixels of the screen. */
const SELECTED_WIDTH = 1.5;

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

  /** The edges to draw. */
  protected scene: EdgeScene | undefined;
  /** What each edge of the scene looks like. */
  protected looks: (Appearance | null)[] = [];
  /** Where the label of each edge is, if it has one. */
  protected labels: (LabelBox | undefined)[] = [];
  /** Around each edge, with its width and its markers: left, top, right, bottom. */
  private boxes = new Float32Array(0);
  /** Which curves are straight. A line is cheaper, and its dashes are where SVG has them. */
  private straight = new Uint8Array(0);
  /** The colours and widths of the page. */
  protected theme: Theme;
  /** The part of the flow that is shown, and how large. `undefined` before the first picture. */
  protected view: EdgeLayerView | undefined;
  /** Listens for the moment when the window has another pixel density than this. */
  private density = 0;

  /**
   * @param canvas - the canvas, in the page
   * @param context - its context
   * @param host - the flow
   */
  constructor(
    /** The canvas. */
    protected readonly canvas: HTMLCanvasElement,
    /** Its context. */
    protected readonly context: CanvasRenderingContext2D,
    /** The flow. */
    protected readonly host: RendererHost,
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
    // The picture was in the memory of a graphics card that has been reset.
    canvas.addEventListener('contextrestored', this.request, { signal });
    // A label was measured with the font that stood in for the one of the page.
    fonts?.addEventListener('loadingdone', this.readAgain, { signal });
  }

  /** Takes other edges to draw, and draws them in the next frame. */
  setScene(scene: EdgeScene): void {
    this.scene = scene;
    this.host.shows(scene);
    this.readAll(scene);
  }

  /** Reads every edge of a new scene. */
  protected readAll(scene: EdgeScene): void {
    const { length } = scene.edges;
    this.looks = new Array<Appearance | null>(length).fill(null);
    this.labels = [];
    this.boxes = new Float32Array(length * 4);
    this.straight = new Uint8Array(scene.curves.length / 8);
    for (let edge = 0; edge < length; edge++) this.read(scene, edge);
  }

  /** Reads the edges at these places of the scene again. */
  update(edges: readonly number[]): void {
    const { host, scene } = this;
    if (!scene) return;
    for (const edge of edges) {
      this.read(scene, edge);
      host.reacts(scene.interaction[edge] ?? 0);
    }
  }

  /** Draws the flow as this view shows it, in this frame. */
  draw(view: EdgeLayerView): void {
    this.view = view;
    this.paint();
  }

  /** Draws once more in the next frame, for a change that is not one of the edges or of the viewport. */
  readonly request = (): void => {
    this.host.clock.frame(this.paint, this);
  };

  /** Ends all it listens to. */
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

  /** Reads the look of an edge and puts its label in its place. */
  protected readLook(edge: Edge | undefined, index: number): Appearance | null {
    const look = edge ? this.host.look(edge) : null;
    const at = edge && look?.label && this.host.labelPosition(edge);
    this.looks[index] = look;
    this.labels[index] =
      look?.label && at ? placeLabel(this.context, look.label, at, this.theme, this.host.labelFontSize) : undefined;
    return look;
  }

  /** Reads what does not change from frame to frame. */
  protected read({ edges, curves, first }: EdgeScene, index: number): void {
    const look = this.readLook(edges[index], index);
    if (!look) return;
    // The hull of the control points is around the curve.
    let left = Infinity;
    let top = left;
    let right = -left;
    let bottom = right;
    const end = (first[index + 1] ?? 0) * 8;
    for (let point = (first[index] ?? 0) * 8; point < end; point += 2) {
      const x = curves[point] ?? 0;
      const y = curves[point + 1] ?? 0;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (point % 8 === 0) this.straight[point / 8] = Number(isStraight(curves, point));
    }
    const width = look.width ?? this.theme.strokeWidth;
    // A pointed corner reaches up to four times half the width out of the line.
    const margin = Math.max(2 * width, markerReach(look.start, width), markerReach(look.end, width));
    this.boxes.set([left - margin, top - margin, right + margin, bottom + margin], index * 4);
  }

  /** Paints everything now. */
  readonly paint = (): void => {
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
    this.paintNodes(visible, view.zoom);
  };

  /** Paints the lines, the markers and the labels of the edges that can be seen. */
  protected paintEdges(scene: EdgeScene, visible: Visible): void {
    const { context, looks, labels, boxes, straight } = this;
    const { edges, curves, first, flags } = scene;
    const leftOut = this.host.leftOut();
    const offset = this.dashOffset();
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
      if (
        !isIn(visible, boxes[box], boxes[box + 1], boxes[box + 2], boxes[box + 3]) &&
        !(label && isIn(visible, label.left, label.top, label.right, label.bottom))
      ) {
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
    if (animates && offset > 0) this.request();
  }

  /** Where the dashes of animated edges are now: above 0 while they move, and 0 for a person who wants no motion. */
  protected dashOffset(): number {
    const { duration, length } = DASH_CYCLE;
    return this.reducedMotion?.matches ? 0 : length * (1 - (this.host.clock.now() % duration) / duration);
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
        addMarker(context, marker, placeMarker(marker, curves, from, to, atStart), scale);
      }
    }
    flush();
    this.paintLabels(edges);
  }

  /** Draws the labels some edges have, over what is there. */
  protected paintLabels(edges: readonly number[]): void {
    for (const edge of edges) {
      const label = this.labels[edge];
      if (label) drawLabel(this.context, label, this.theme);
    }
  }

  /** The nodes without an element: rectangles in the colours of the theme, and labels while they can be read. */
  private paintNodes(visible: Visible, zoom: number): void {
    const { context, theme } = this;
    const groups: NodePicture[] = [];
    const others: NodePicture[] = [];
    for (const picture of this.host.nodes()) {
      const { bounds, isGroup } = picture;
      if (bounds && isIn(visible, bounds.x, bounds.y, bounds.x2, bounds.y2)) (isGroup ? groups : others).push(picture);
    }
    context.globalAlpha = 1;
    context.lineJoin = 'miter';
    context.strokeStyle = theme.nodeBorder;
    context.lineWidth = theme.nodeBorderWidth;
    // One path for all of them is several times as fast as a rectangle after the other.
    for (const list of [groups, others]) {
      if (list.length === 0) continue;
      this.addRects(list);
      context.fillStyle = list === groups ? theme.group : theme.node;
      context.fill();
      if (theme.nodeBorderWidth > 0) context.stroke();
    }
    const selected = [...groups, ...others].filter(({ isSelected }) => isSelected);
    if (selected.length > 0) {
      this.addRects(selected);
      // The shadow of a selected node is thinner than a pixel here.
      context.lineWidth = Math.max(3 * theme.nodeBorderWidth, SELECTED_WIDTH / zoom);
      context.stroke();
    }
    if (NODE_FONT_SIZE * zoom < LEGIBLE) return;
    context.fillStyle = theme.nodeLabel;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    setFont(context, `${theme.fontStyle} ${theme.fontWeight} ${String(NODE_FONT_SIZE)}px ${theme.fontFamily}`);
    for (const { bounds, label } of others) {
      // The browser keeps the shapes of the letters it has drawn. A text that is too long becomes narrower.
      if (bounds && label) {
        context.fillText(label, (bounds.x + bounds.x2) / 2, (bounds.y + bounds.y2) / 2, bounds.x2 - bounds.x);
      }
    }
    context.textAlign = 'start';
    context.textBaseline = 'alphabetic';
  }

  private addRects(pictures: readonly NodePicture[]): void {
    this.context.beginPath();
    for (const { bounds } of pictures) {
      if (bounds) this.context.rect(bounds.x, bounds.y, bounds.x2 - bounds.x, bounds.y2 - bounds.y);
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
export const isStraight = (curves: Float32Array, at: number): boolean =>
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
