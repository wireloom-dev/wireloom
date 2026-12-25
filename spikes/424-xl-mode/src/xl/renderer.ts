import type { Viewport, XYPosition } from '@wireloom/kernel';
import { ROW } from './columns';
import { edgeFragment, edgeVertex, nodeFragment, nodeVertex } from './shaders';
import type { XlStore } from './xl-store';

interface TableFormat {
  readonly internal: number;
  readonly format: number;
  readonly type: number;
  /** Numbers of the array for each node. */
  readonly numbers: number;
}

/** A column of the nodes as a texture. */
class Table {
  private readonly texture: WebGLTexture;
  private rows = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly unit: number,
    private readonly format: TableFormat,
  ) {
    this.texture = gl.createTexture();
    this.bind();
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
      gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
    }
  }

  private bind(): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + this.unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
  }

  write(column: ArrayBufferView, length: number, part: { from: number; to: number } | undefined): void {
    const { gl } = this;
    const { internal, format, type, numbers } = this.format;
    const rows = length / numbers / ROW;
    if (rows !== this.rows) {
      this.bind();
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, ROW, rows, 0, format, type, column);
      this.rows = rows;
    } else if (part) {
      this.bind();
      const from = Math.floor(part.from / ROW);
      const to = Math.ceil(part.to / ROW);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, ROW, to - from, format, type, column, from * ROW * numbers);
    }
  }
}

/** What was drawn last. */
export interface Drawn {
  readonly view: Viewport;
  readonly drag: XYPosition;
  readonly version: number;
  readonly nodes: number;
}

/** Draws the columns of a store with WebGL2: two draw calls, whatever the graph. */
export class XlRenderer {
  drawn: Drawn | undefined;
  /** Milliseconds of the graphics card, for the draws it was asked about. */
  gpuTimes: number[] = [];
  private readonly gl: WebGL2RenderingContext;
  private readonly edges: WebGLProgram;
  private readonly nodes: WebGLProgram;
  private readonly tables: { places: Table; nodeFlags: Table; labels: Table };
  private readonly ends: WebGLBuffer;
  private readonly edgeFlags: WebGLBuffer;
  private readonly uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private edgeRoom = 0;
  private readonly timer: { TIME_ELAPSED_EXT: number } | null;
  private query: WebGLQuery | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: XlStore,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) throw new Error('WebGL2 is not there.');
    this.gl = gl;
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number } | null;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.edges = this.program(edgeVertex, edgeFragment);
    this.nodes = this.program(nodeVertex, nodeFragment);
    this.tables = {
      places: new Table(gl, 0, { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, numbers: 4 }),
      nodeFlags: new Table(gl, 1, {
        internal: gl.R8UI,
        format: gl.RED_INTEGER,
        type: gl.UNSIGNED_BYTE,
        numbers: 1,
      }),
      labels: new Table(gl, 2, {
        internal: gl.RGBA32UI,
        format: gl.RGBA_INTEGER,
        type: gl.UNSIGNED_INT,
        numbers: 4,
      }),
    };
    this.ends = gl.createBuffer();
    this.edgeFlags = gl.createBuffer();
    this.writeGlyphs();
    const attribute = (name: string, buffer: WebGLBuffer, size: number, type: number): void => {
      const at = gl.getAttribLocation(this.edges, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribIPointer(at, size, type, 0, 0);
      gl.vertexAttribDivisor(at, 1);
    };
    attribute('ends', this.ends, 2, gl.UNSIGNED_INT);
    attribute('edgeFlags', this.edgeFlags, 1, gl.UNSIGNED_BYTE);
    for (const [program, names] of [
      [this.edges, ['places', 'nodeFlags']],
      [this.nodes, ['places', 'nodeFlags', 'labels', 'glyphs']],
    ] as const) {
      gl.useProgram(program);
      names.forEach((name, unit) => {
        gl.uniform1i(this.uniform(program, name), unit);
      });
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  draw(view: Viewport, size: { width: number; height: number }, dpr: number): void {
    const { gl, canvas, store } = this;
    const [width, height] = [Math.round(size.width * dpr), Math.round(size.height * dpr)];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.upload();
    const isTimed = this.beginQuery();
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const drag = store.drag();
    const { nodeCount, edgeCount } = store.columns;
    for (const program of [this.edges, this.nodes]) {
      gl.useProgram(program);
      gl.uniform3f(this.uniform(program, 'view'), view.x * dpr, view.y * dpr, view.zoom * dpr);
      gl.uniform2f(this.uniform(program, 'size'), width, height);
      gl.uniform2f(this.uniform(program, 'drag'), drag.x, drag.y);
      if (program === this.edges) {
        const zoom = view.zoom * dpr;
        const parts = zoom < 0.08 ? 4 : zoom < 0.4 ? 10 : 24;
        gl.uniform1f(this.uniform(program, 'parts'), parts);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (parts + 1) * 2, edgeCount);
      } else {
        gl.uniform1f(this.uniform(program, 'zoom'), view.zoom * dpr);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nodeCount);
      }
    }
    if (isTimed && this.timer) gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    this.drawn = { view, drag, version: store.version(), nodes: nodeCount };
  }

  destroy(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private upload(): void {
    const { gl, store } = this;
    const { columns, changed } = store;
    const { places, nodeFlags, labels, ends, edgeFlags } = columns;
    if (!nodeFlags.length) return;
    this.tables.places.write(places, places.length, changed.places.take());
    this.tables.nodeFlags.write(nodeFlags, nodeFlags.length, changed.nodeFlags.take());
    const codes = new Uint32Array(labels.buffer);
    this.tables.labels.write(codes, codes.length, changed.labels.take());
    const isLarger = this.edgeRoom !== edgeFlags.length;
    this.edgeRoom = edgeFlags.length;
    for (const [buffer, column, range, numbers] of [
      [this.ends, ends, changed.ends, 2],
      [this.edgeFlags, edgeFlags, changed.edgeFlags, 1],
    ] as const) {
      const part = range.take();
      if (!part && !isLarger) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (isLarger) gl.bufferData(gl.ARRAY_BUFFER, column, gl.DYNAMIC_DRAW);
      else if (part) {
        const from = part.from * numbers;
        const length = (part.to - part.from) * numbers;
        gl.bufferSubData(gl.ARRAY_BUFFER, from * column.BYTES_PER_ELEMENT, column, from, length);
      }
    }
  }

  /** The letters, once. A label on the screen is only ever looked up in here. */
  private writeGlyphs(): void {
    const { gl } = this;
    const [width, height] = [32, 72];
    const canvas = new OffscreenCanvas(width * 16, height * 6);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('There is no 2D canvas.');
    context.font = `500 ${String(height * 0.72)}px Consolas, monospace`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let index = 1; index < 95; index++) {
      const letter = String.fromCharCode(32 + index);
      context.fillText(letter, ((index & 15) + 0.5) * width, ((index >> 4) + 0.5) * height, width);
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  private program(vertex: string, fragment: string): WebGLProgram {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('The context is lost.');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
    return program;
  }

  private uniform(program: WebGLProgram, name: string): WebGLUniformLocation | null {
    let known = this.uniforms.get(program);
    if (!known) this.uniforms.set(program, (known = new Map()));
    let location = known.get(name);
    if (location === undefined) known.set(name, (location = this.gl.getUniformLocation(program, name)));
    return location;
  }

  /** Asks for the time of a draw, one at a time, because the answer comes some frames later. */
  private beginQuery(): boolean {
    const { gl, timer } = this;
    if (!timer) return false;
    if (this.query) {
      if (!gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) return false;
      this.gpuTimes.push((gl.getQueryParameter(this.query, gl.QUERY_RESULT) as number) / 1e6);
    }
    this.query ??= gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, this.query);
    return true;
  }
}
