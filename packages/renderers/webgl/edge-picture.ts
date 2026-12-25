import type { LineData } from './line-data';
import type { Records } from './records';
import { FLATNESS, LINE_FRAGMENT, LINE_VERTEX, MARKER_FRAGMENT, MARKER_VERTEX, STYLE_ROW } from './shaders';

/** What part of a flow is on a picture, in device pixels. */
export interface PictureView {
  readonly width: number;
  readonly height: number;
  /** Device pixels in one unit of the flow. */
  readonly scale: number;
  /** Where the origin of the flow is. */
  readonly x: number;
  readonly y: number;
  /** Where the dashes that move are. */
  readonly dashOffset: number;
}

/** The most parts a curve is cut into. */
const MOST_PARTS = 64;

/** Where the numbers of a record go: the input of the shader, how many, and which is the first. */
type Layout = readonly (readonly [input: number, size: number, from: number])[];

interface Program {
  readonly program: WebGLProgram;
  readonly uniform: (name: string) => WebGLUniformLocation | null;
}

/** The shaders. After a loss of the context they are made again. */
interface Life {
  readonly line: Program;
  readonly marker: Program;
}

/** The numbers of one flow on the graphics card. */
interface Buffers {
  readonly texture: WebGLTexture;
  readonly lines: Buffer;
  readonly curves: Buffer;
  readonly markers: Buffer;
  /** Set when the card has no room for them. */
  failed: boolean;
}

interface Buffer {
  readonly array: WebGLVertexArrayObject;
  readonly buffer: WebGLBuffer;
  /** The numbers it was made for. Another array needs another size. */
  numbers?: Float32Array;
}

/**
 * The canvas with the lines and the markers of one flow, below the one with everything else. The graphics card draws
 * it with WebGL2. Whatever goes wrong, `draw` says so and the canvas is not to be seen, so that something else can
 * stand for it.
 */
export class EdgePicture {
  private canvas: HTMLCanvasElement | undefined;
  private gl: WebGL2RenderingContext | null = null;
  /** `null` when the shaders do not work here, `undefined` before the first picture and after a loss. */
  private life: Life | null | undefined;
  private buffers: Buffers | undefined;
  /** Whether the browser has no WebGL2, or not for this canvas. That does not change. */
  private isImpossible = false;

  /** Called when there may be a picture where there was none, or the other way round. */
  changed: (() => void) | undefined;
  /** Whether the canvas is on its way into the page. It comes in the same render as the first scene, or before. */
  isComing = true;

  /** Whether it is worth to keep the numbers for a picture. */
  get isPossible(): boolean {
    return !this.isImpossible;
  }

  /**
   * Gives it the canvas to draw on.
   *
   * @param canvas - in the page, and with no context yet
   * @returns what takes the canvas away and gives its context back
   */
  attach(canvas: HTMLCanvasElement): () => void {
    const listening = new AbortController();
    const { signal } = listening;
    const tell = (): void => {
      this.life = undefined;
      this.buffers = undefined;
      this.changed?.();
    };
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        // Without it the browser does not give the context back.
        event.preventDefault();
        tell();
      },
      { signal },
    );
    canvas.addEventListener('webglcontextrestored', tell, { signal });
    this.canvas = canvas;
    this.isComing = false;
    this.changed?.();
    return () => {
      listening.abort();
      // A browser does it late when nobody says that it is done, and a page has only some.
      this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
      this.canvas = undefined;
      this.gl = null;
      this.life = undefined;
      this.buffers = undefined;
    };
  }

  /**
   * Draws the lines and the markers of the flow.
   *
   * @param data - the numbers to draw
   * @param view - what part of the flow, and how large
   * @returns whether the picture can be seen now
   */
  draw(data: LineData, view: PictureView): boolean {
    const isDrawn = this.tryDraw(data, view);
    if (this.canvas) this.canvas.style.visibility = isDrawn ? '' : 'hidden';
    return isDrawn;
  }

  /** Forgets the edges. The canvas stays for the next ones. */
  end(): void {
    if (this.gl && this.buffers) deleteBuffers(this.gl, this.buffers);
    this.buffers = undefined;
    if (this.canvas) this.canvas.style.visibility = 'hidden';
  }

  private tryDraw(data: LineData, view: PictureView): boolean {
    const { canvas } = this;
    if (!canvas || this.isImpossible) return false;
    // Without a graphics card a browser may do its work in software, and there the 2D canvas is faster. And what was
    // drawn stays in the canvas, for a copy of the page as an image.
    this.gl ??= canvas.getContext('webgl2', {
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      failIfMajorPerformanceCaveat: true,
    });
    const { gl } = this;
    if (!gl) {
      this.isImpossible = true;
      return false;
    }
    if (gl.isContextLost()) return false;
    if (this.life === undefined) this.life = createLife(gl);
    const { life } = this;
    if (!life) return false;
    const { width, height } = view;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    // A browser gives less than it was asked for when the canvas is too large.
    if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) return false;
    this.buffers ??= createBuffers(gl);
    upload(gl, this.buffers, data);
    if (this.buffers.failed) return false;
    paint(gl, life, this.buffers, data, view);
    // It may have gone on the way.
    return !gl.isContextLost();
  }
}

function createLife(gl: WebGL2RenderingContext): Life | null {
  const line = link(gl, LINE_VERTEX, LINE_FRAGMENT);
  const marker = link(gl, MARKER_VERTEX, MARKER_FRAGMENT);
  if (line && marker) return { line, marker };
  return null;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // It goes with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const known = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    uniform: (name) => {
      const found = known.get(name) ?? gl.getUniformLocation(program, name);
      known.set(name, found);
      return found;
    },
  };
}

function createBuffers(gl: WebGL2RenderingContext): Buffers {
  const create = (stride: number, layout: Layout): Buffer => {
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const style = layout.length;
    layout.forEach(([input, size, from]) => {
      gl.enableVertexAttribArray(input);
      gl.vertexAttribPointer(input, size, gl.FLOAT, false, stride * 4, from * 4);
      gl.vertexAttribDivisor(input, 1);
    });
    const last = style === 1 ? 1 : 3;
    gl.enableVertexAttribArray(last);
    gl.vertexAttribIPointer(last, 1, gl.UNSIGNED_INT, stride * 4, (stride - 1) * 4);
    gl.vertexAttribDivisor(last, 1);
    return { array, buffer };
  };
  return {
    texture: gl.createTexture(),
    lines: create(8, [
      [0, 4, 0],
      [2, 3, 4],
    ]),
    curves: create(12, [
      [0, 4, 0],
      [1, 4, 4],
      [2, 3, 8],
    ]),
    markers: create(5, [[0, 4, 0]]),
    failed: false,
  };
}

function deleteBuffers(gl: WebGL2RenderingContext, { texture, lines, curves, markers }: Buffers): void {
  gl.deleteTexture(texture);
  for (const { array, buffer } of [lines, curves, markers]) {
    gl.deleteVertexArray(array);
    gl.deleteBuffer(buffer);
  }
}

/** Brings to the graphics card what it does not have yet. */
function upload(gl: WebGL2RenderingContext, buffers: Buffers, { styles, lines, curves, markers }: LineData): void {
  const isNew =
    buffers.lines.numbers !== lines.numbers ||
    buffers.curves.numbers !== curves.numbers ||
    buffers.markers.numbers !== markers.numbers;
  // What had no room before has none now.
  if (buffers.failed && !isNew) return;
  const send = (to: Buffer, records: Records): void => {
    const { numbers, stride } = records;
    const ranges = records.take();
    gl.bindBuffer(gl.ARRAY_BUFFER, to.buffer);
    if (to.numbers !== numbers) {
      to.numbers = numbers;
      gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.DYNAMIC_DRAW);
      return;
    }
    for (const [from, end] of ranges) {
      gl.bufferSubData(gl.ARRAY_BUFFER, from * stride * 4, numbers, from * stride, (end - from) * stride);
    }
  };
  send(buffers.lines, lines);
  send(buffers.curves, curves);
  send(buffers.markers, markers);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, buffers.texture);
  if (isNew || styles.changed) {
    styles.changed = false;
    const { texels } = styles;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const rows = texels.length / 4 / STYLE_ROW;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, STYLE_ROW, rows, 0, gl.RGBA, gl.FLOAT, texels);
  }
  // Asking makes the browser wait for the graphics card, so not for each picture.
  if (isNew) buffers.failed = gl.getError() !== gl.NO_ERROR;
}

function paint(
  gl: WebGL2RenderingContext,
  life: Life,
  { lines, curves, markers }: Buffers,
  data: LineData,
  { width, height, scale, x, y, dashOffset }: PictureView,
): void {
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // The origin of WebGL is at the bottom, and the one of a flow at the top.
  const use = ({ program, uniform }: Program): void => {
    gl.useProgram(program);
    gl.uniform4f(
      uniform('toClip'),
      (2 * scale) / width,
      (-2 * scale) / height,
      (2 * x) / width - 1,
      1 - (2 * y) / height,
    );
    gl.uniform1f(uniform('pixels'), scale);
  };
  const draw = ({ array }: Buffer, vertices: number, count: number): void => {
    if (count === 0) return;
    gl.bindVertexArray(array);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, count);
  };
  const { uniform } = life.line;
  use(life.line);
  gl.uniform1f(uniform('offset'), dashOffset);
  const parts = Math.min(MOST_PARTS, Math.max(2, Math.ceil(Math.sqrt((0.75 * data.bend * scale) / FLATNESS))));
  gl.uniform1i(uniform('parts'), parts);
  draw(curves, 2 * (parts + 1), data.curves.count);
  gl.uniform1i(uniform('parts'), 1);
  draw(lines, 4, data.lines.count);
  use(life.marker);
  draw(markers, 4, data.markers.count);
}
