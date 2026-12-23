// WebGL2: one instance per cubic segment, tessellated in the vertex shader from `gl_VertexID`, so
// there is no vertex buffer and a drag rewrites only the instances of the edges that moved.
import type { Provider } from '@angular/core';
import { EdgeLayer, plainEdge, STROKE, STROKE_SELECTED, type EdgeRenderer, type LayerView } from '../flow/edge-layer';
import { HIDDEN, SELECTED, type EdgeScene } from '../flow/scene';

const VERTEX = `#version 300 es
layout(location=0) in vec4 a0;      // start, control 1
layout(location=1) in vec4 a1;      // control 2, end
layout(location=2) in vec4 color;
layout(location=3) in vec2 widths;  // stroke, interaction
layout(location=4) in uint edge;
uniform vec4 map;                   // clip = flow * map.xy + map.zw
uniform float pixel;                // device pixels per flow unit
uniform int steps;
uniform bool pick;
flat out vec4 paint;
out float across;
out float half_;
void main() {
  if (widths.x == 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  float t = float(gl_VertexID / 2) / float(steps);
  float u = 1.0 - t;
  vec2 p = u*u*u*a0.xy + 3.0*u*u*t*a0.zw + 3.0*u*t*t*a1.xy + t*t*t*a1.zw;
  vec2 d = 3.0*u*u*(a0.zw - a0.xy) + 6.0*u*t*(a1.xy - a0.zw) + 3.0*t*t*(a1.zw - a1.xy);
  if (dot(d, d) < 1e-6) d = a1.zw - a0.xy;
  vec2 n = normalize(vec2(-d.y, d.x) + vec2(0.0, 1e-9));
  float w = (pick ? widths.y : widths.x) * pixel;   // device pixels
  float side = (gl_VertexID % 2 == 0) ? -1.0 : 1.0;
  half_ = max(w, 1.0) * 0.5 + (pick ? 0.0 : 0.5);   // half a pixel of feather
  across = side * half_;
  p += n * across / pixel;
  if (pick) {
    uint id = edge + 1u;
    paint = vec4(uvec4(id, id >> 8, id >> 16, 255u) & 255u) / 255.0;
  } else {
    paint = vec4(color.rgb, color.a * min(w, 1.0));   // thinner than a pixel: fainter, not thinner
  }
  gl_Position = vec4(p * map.xy + map.zw, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
flat in vec4 paint;
in float across;
in float half_;
uniform bool pick;
out vec4 out_;
void main() {
  if (pick) { out_ = paint; return; }
  float a = paint.a * clamp(half_ - abs(across), 0.0, 1.0);
  out_ = vec4(paint.rgb * a, a);
}`;

export interface WebGlEdgeRenderer extends EdgeRenderer {
  /** Colour picking, for the comparison with the spatial index. Point in flow coordinates. */
  pick(x: number, y: number, view: LayerView): number;
}

function createWebGlRenderer(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext): WebGlEdgeRenderer {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('no shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link');
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uMap = uniform('map');
  const uPixel = uniform('pixel');
  const uSteps = uniform('steps');
  const uPick = uniform('pick');

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attribute = (location: number, size: number, type: number, stride: number, start: number, buffer: WebGLBuffer) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    if (type === gl.UNSIGNED_INT) gl.vertexAttribIPointer(location, size, type, stride, start);
    else gl.vertexAttribPointer(location, size, type, type === gl.UNSIGNED_BYTE, stride, start);
    gl.vertexAttribDivisor(location, 1);
  };
  const curves = gl.createBuffer();
  const colors = gl.createBuffer();
  const widths = gl.createBuffer();
  const owners = gl.createBuffer();
  attribute(0, 4, gl.FLOAT, 32, 0, curves);
  attribute(1, 4, gl.FLOAT, 32, 16, curves);
  attribute(2, 4, gl.UNSIGNED_BYTE, 4, 0, colors);
  attribute(3, 2, gl.FLOAT, 8, 0, widths);
  attribute(4, 1, gl.UNSIGNED_INT, 4, 0, owners);

  const target = gl.createFramebuffer();
  const pixel = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, pixel);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pixel);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  let scene: EdgeScene | undefined;
  let segments = 0;
  const color = (edge: number) => ((scene?.flags[edge] ?? 0) & SELECTED ? STROKE_SELECTED : STROKE);
  const widthOf = (edge: number) => ((scene?.flags[edge] ?? 0) & HIDDEN ? 0 : 1);
  const styles = (edge: number) => {
    if (!scene) return;
    const from = scene.first[edge] ?? 0;
    const count = (scene.first[edge + 1] ?? 0) - from;
    gl.bindBuffer(gl.ARRAY_BUFFER, curves);
    gl.bufferSubData(gl.ARRAY_BUFFER, from * 32, scene.curves, from * 8, count * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, widths);
    const pairs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) pairs.set([widthOf(edge), scene.interaction[edge] ?? 0], i * 2);
    gl.bufferSubData(gl.ARRAY_BUFFER, from * 8, pairs);
    gl.bindBuffer(gl.ARRAY_BUFFER, colors);
    gl.bufferSubData(gl.ARRAY_BUFFER, from * 4, new Uint32Array(count).fill(color(edge)));
  };
  const paint = (map: readonly [number, number, number, number], pixels: number, steps: number, pick: boolean) => {
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform4f(uMap, ...map);
    gl.uniform1f(uPixel, pixels);
    gl.uniform1i(uSteps, steps);
    gl.uniform1i(uPick, pick ? 1 : 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (steps + 1) * 2, segments);
  };
  // Fewer steps when zoomed out: a curve a few pixels long needs no 32 of them.
  const stepsFor = (zoom: number) => (zoom < 0.25 ? 8 : zoom < 0.75 ? 16 : 32);

  return {
    setScene(next) {
      scene = next;
      segments = next.curves.length / 8;
      const ids = new Uint32Array(segments);
      const pairs = new Float32Array(segments * 2);
      const rgba = new Uint32Array(segments);
      for (let e = 0; e < next.flags.length; e++)
        for (let s = next.first[e] ?? 0; s < (next.first[e + 1] ?? 0); s++) {
          ids[s] = e;
          rgba[s] = color(e);
          pairs.set([widthOf(e), next.interaction[e] ?? 0], s * 2);
        }
      for (const [buffer, data] of [
        [curves, next.curves],
        [colors, rgba],
        [widths, pairs],
        [owners, ids],
      ] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      }
    },
    update(edges) {
      edges.forEach(styles);
    },
    draw(view) {
      const width = Math.round(view.width * view.dpr);
      const height = Math.round(view.height * view.dpr);
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const sx = (2 * view.zoom) / view.width;
      const sy = (-2 * view.zoom) / view.height;
      paint(
        [sx, sy, (2 * view.x) / view.width - 1, 1 - (2 * view.y) / view.height],
        view.zoom * view.dpr,
        stepsFor(view.zoom),
        false,
      );
    },
    pick(x, y, view) {
      // A one pixel framebuffer whose clip space is the device pixel under the pointer.
      const k = view.zoom * view.dpr;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.BLEND);
      paint([2 * k, -2 * k, -2 * k * x, 2 * k * y], k, stepsFor(view.zoom), true);
      const out = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return (out[0] ?? 0) + (out[1] ?? 0) * 256 + (out[2] ?? 0) * 65536 - 1;
    },
    destroy() {
      scene = undefined;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

class WebGlEdgeLayer extends EdgeLayer {
  readonly draws = plainEdge;
  create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
    return gl && createWebGlRenderer(canvas, gl);
  }
}

export const provideWebGlEdgeLayer = (): Provider => ({ provide: EdgeLayer, useClass: WebGlEdgeLayer });
