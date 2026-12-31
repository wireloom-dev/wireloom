import { edgeFlags, type EdgeScene } from '@wireloom/primitives';
import {
  ɵCanvasEdgeRenderer as CanvasEdgeRenderer,
  ɵmarkerScale as markerScale,
  type ɵAppearance as Appearance,
  type ɵMarkerLook as MarkerLook,
  type ɵRendererHost as RendererHost,
} from '@wireloom/renderers/canvas';
import type { EdgePicture } from './edge-picture';
import { LineData } from './line-data';

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];
type Visible = readonly [left: number, top: number, right: number, bottom: number];

/** An edge whose look changes for each frame leaves its old ones behind. With so many the table is made anew. */
const STALE_STYLES = 16_384;

/**
 * Draws the lines and the markers of the edges with WebGL2, and everything else as the canvas does, on top of them.
 * While there is no picture from the graphics card, it draws the lines as the canvas does too.
 */
export class WebglEdgeRenderer extends CanvasEdgeRenderer {
  private readonly data = new LineData();
  /** Whether the canvas has what it needs to draw the lines itself. */
  private strokes = false;
  /** An edge does not fit in its place any more, or there are too many styles nobody has. */
  private isStale = false;
  private mostStyles = STALE_STYLES;
  /** The edge that is left out of the picture. */
  private out: string | undefined;
  private readonly animated = new Set<number>();
  private readonly colors = new Map<string, Rgba>();

  /**
   * @param canvas - the canvas, in the page
   * @param context - its context
   * @param host - the flow
   * @param picture - what draws the lines
   */
  constructor(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    host: RendererHost,
    private readonly picture: EdgePicture,
  ) {
    super(canvas, context, host);
    // At once: what the canvas for WebGL shows is gone already.
    picture.changed = this.paint;
  }

  override destroy(): void {
    super.destroy();
    this.picture.changed = undefined;
    this.picture.end();
  }

  protected override readAll(scene: EdgeScene): void {
    this.strokes = false;
    const { length } = scene.edges;
    this.looks = new Array<Appearance | null>(length).fill(null);
    this.labels = [];
    this.layOut(scene, true);
  }

  protected override read(scene: EdgeScene, index: number): void {
    if (this.strokes) super.read(scene, index);
    else this.readLook(scene.edges[index], index);
    this.write(scene, index);
  }

  protected override paintEdges(scene: EdgeScene, visible: Visible): void {
    const { canvas, context, view } = this;
    if (!view || canvas.width === 0 || canvas.height === 0) return;
    if (this.picture.isComing) {
      // It paints when the canvas is there. A flow with no place for it has none in the next frame either.
      this.picture.isComing = false;
      this.request();
      return;
    }
    this.leaveOut(scene);
    if (this.isStale || this.data.styles.size > this.mostStyles) this.layOut(scene, false);
    const { width, height } = canvas;
    const scale = view.zoom * view.dpr;
    const x = view.x * view.dpr;
    const y = view.y * view.dpr;
    const dashOffset = this.dashOffset();
    const isAsked = this.host.usesWebgl();
    if (!isAsked) this.picture.end();
    if (!isAsked || !this.picture.draw(this.data, { width, height, scale, x, y, dashOffset })) {
      if (!this.strokes) {
        // What the canvas needs to know of each edge. From now on it is kept up to date as well.
        this.strokes = true;
        super.readAll(scene);
      }
      super.paintEdges(scene, visible);
      return;
    }
    this.strokes = false;
    context.globalAlpha = 1;
    const labels: number[] = [];
    this.labels.forEach((label, edge) => {
      if (!label || !this.isShown(scene, edge)) return;
      const [left, top, right, bottom] = visible;
      if (label.left < right && label.right > left && label.top < bottom && label.bottom > top) labels.push(edge);
    });
    this.paintLabels(labels);
    if (dashOffset > 0 && this.isMoving(scene, visible)) this.request();
  }

  /** Whether dashes move in the part of the flow that is to be seen. */
  private isMoving(scene: EdgeScene, [left, top, right, bottom]: Visible): boolean {
    for (const edge of this.animated) {
      if (!this.isShown(scene, edge)) continue;
      const points = scene.curves.subarray((scene.first[edge] ?? 0) * 8, (scene.first[edge + 1] ?? 0) * 8);
      const xs = points.filter((_, at) => at % 2 === 0);
      const ys = points.filter((_, at) => at % 2 === 1);
      const isOut = Math.min(...xs) > right || Math.max(...xs) < left || Math.min(...ys) > bottom;
      if (!isOut && Math.max(...ys) >= top) return true;
    }
    return false;
  }

  private isShown({ edges, flags }: EdgeScene, edge: number): boolean {
    return ((flags[edge] ?? 0) & edgeFlags.hidden) === 0 && (this.out === undefined || edges[edge]?.id !== this.out);
  }

  /** Leaves out the edge whose end the user moves, and brings back the one before. */
  private leaveOut(scene: EdgeScene): void {
    const before = this.out;
    this.out = this.host.leftOut();
    if (this.out === before) return;
    scene.edges.forEach(({ id }, edge) => {
      if (id === before || id === this.out) this.write(scene, edge);
    });
  }

  /** Gives every edge a place in the numbers for the graphics card. */
  private layOut(scene: EdgeScene, reads: boolean): void {
    this.isStale = false;
    this.animated.clear();
    // The theme may be another one, and a name such as `CanvasText` another colour with it.
    this.colors.clear();
    if (reads) scene.edges.forEach((edge, index) => this.readLook(edge, index));
    if (!this.picture.isPossible) return;
    this.data.layOut(scene, this.looks);
    for (let edge = 0; edge < scene.edges.length; edge++) this.write(scene, edge);
    this.mostStyles = 2 * this.data.styles.size + STALE_STYLES;
  }

  /** Writes the numbers of an edge for the graphics card. */
  private write(scene: EdgeScene, edge: number): void {
    if (!this.picture.isPossible) return;
    const look = this.looks[edge] ?? null;
    if (look?.animated) this.animated.add(edge);
    else this.animated.delete(edge);
    const shown = look && this.isShown(scene, edge) ? look : null;
    const styles = {
      line: shown ? this.styleOf(shown) : 0,
      start: shown?.start ? this.markerStyleOf(shown.start, shown) : 0,
      end: shown?.end ? this.markerStyleOf(shown.end, shown) : 0,
    };
    if (!this.data.write(scene, edge, look, styles)) this.isStale = true;
  }

  private styleOf(look: Appearance): number {
    const { theme } = this;
    return this.data.styles.placeOf(look.key, () => {
      const [red, green, blue, alpha] = this.colorOf(look.stroke, look.selected ? theme.selectedStroke : theme.stroke);
      // An odd number of lengths counts twice: what is a dash the first time is a gap the second.
      const dash = look.dash.length % 2 === 0 ? look.dash : [...look.dash, ...look.dash];
      const width = look.width ?? theme.strokeWidth;
      return [red, green, blue, alpha * look.opacity, width, dash.length, look.animated ? 1 : 0, 0, ...dash];
    });
  }

  private markerStyleOf(marker: MarkerLook, look: Appearance): number {
    const scale = markerScale(marker, look.width ?? this.theme.strokeWidth);
    const { color, filled, points, strokeWidth } = marker;
    return this.data.styles.placeOf(['marker', color, filled, scale, strokeWidth].join(), () => {
      const xs = points.map(({ x }) => x);
      const ys = points.map(({ y }) => y);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const corners = points.flatMap(({ x, y }) => [x, y]);
      const paint = this.colorOf(color, this.theme.stroke);
      return [...paint, scale, strokeWidth, filled ? 1 : 0, points.length, ...box, ...corners];
    });
  }

  /** The numbers of a colour. The canvas knows every way to write one, and what a wrong one means. */
  private colorOf(color: string | undefined, otherwise: string): Rgba {
    const key = `${color ?? ''}|${otherwise}`;
    let found = this.colors.get(key);
    if (!found) {
      const { context } = this;
      context.fillStyle = otherwise;
      if (color !== undefined) context.fillStyle = color;
      found = parse(context.fillStyle) ?? this.pixelOf();
      this.colors.set(key, found);
    }
    return found;
  }
  /** The colour the context has now, in a pixel of the canvas. The next frame clears it, and nothing is drawn yet. */
  private pixelOf(): Rgba {
    const { context } = this;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.clearRect(0, 0, 1, 1);
    context.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
    context.clearRect(0, 0, 1, 1);
    context.restore();
    return [red / 255, green / 255, blue / 255, alpha / 255];
  }
}

/** Reads a colour as a context writes it: `#rrggbb` or `rgba()`. `undefined` for a newer notation, such as `oklch()`. */
function parse(color: string): Rgba | undefined {
  if (color.startsWith('#')) {
    const all = Number.parseInt(color.slice(1), 16);
    return [(all >> 16) / 255, ((all >> 8) & 255) / 255, (all & 255) / 255, 1];
  }
  if (!color.startsWith('rgba(')) return undefined;
  const [red = 0, green = 0, blue = 0, alpha = 0] = color.slice(5, -1).split(',').map(Number);
  return [red / 255, green / 255, blue / 255, alpha];
}
