import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/core';

export type MixerNode =
  | Node<{ color: string }, 'dye'>
  | Node<{ count: number; soft: number }, 'waves'>
  | Node<{ turn: number }, 'swirl'>
  | Node<Record<string, never>, 'screen'>;

/** The color at a place and a time, written to `out` as three numbers from 0 to 255. */
type Shade = (u: number, v: number, time: number, out: Float32Array) => void;

const dark: Shade = (_u, _v, _time, out) => {
  out.set([22, 11, 32]);
};

/** What the graph means: each node is a function of the nodes that lead to it, and the canvases draw the functions. */
@Injectable()
export class Mixer {
  readonly nodes = signal<MixerNode[]>([]);
  readonly edges = signal<Edge[]>([]);

  // The settings as text: they stay equal while a node is only dragged, so nothing is put together again.
  private readonly settings = computed(() =>
    JSON.stringify(this.nodes().map(({ id, type, data }) => ({ id, type, data }))),
  );
  private readonly shades = computed(() => {
    const nodes = new Map((JSON.parse(this.settings()) as MixerNode[]).map((node) => [node.id, node]));
    const shades = new Map<string, Shade>();
    const into = (id: string, handle: string, path: readonly string[]): Shade => {
      const source = this.edges().find((edge) => edge.target === id && edge.targetHandle === handle)?.source;
      return source === undefined || path.includes(source) ? dark : build(source, [...path, source]);
    };
    const build = (id: string, path: readonly string[]): Shade => {
      const node = nodes.get(id);
      if (node?.type === 'dye') return dye(node.data.color);
      if (node?.type === 'waves') return waves(into(id, 'a', path), into(id, 'b', path), node.data);
      if (node?.type === 'swirl') return swirl(into(id, 'a', path), node.data.turn);
      return node ? into(id, 'a', path) : dark;
    };
    for (const id of nodes.keys()) shades.set(id, build(id, [id]));
    return shades;
  });

  private readonly canvases = new Map<HTMLCanvasElement, string>();
  /** The canvases that are on the screen. The others are not painted. */
  private readonly seen = new Set<Element>();
  private watcher?: IntersectionObserver;
  private readonly view = inject(DOCUMENT).defaultView;
  private frame = 0;
  private last = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      // The window of the server knows no frames, and none was asked for there.
      if (this.frame !== 0) this.view?.cancelAnimationFrame(this.frame);
      this.watcher?.disconnect();
    });
  }

  /** Called in the browser only, by the nodes that show a picture. Returns the function that takes it off again. */
  show(canvas: HTMLCanvasElement, id: string): () => void {
    this.watcher ??= new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) this.seen.add(target);
        else this.seen.delete(target);
      }
      this.view?.cancelAnimationFrame(this.frame);
      this.paint(this.last);
    });
    this.canvases.set(canvas, id);
    this.watcher.observe(canvas);
    return () => {
      this.watcher?.unobserve(canvas);
      this.canvases.delete(canvas);
      this.seen.delete(canvas);
    };
  }

  private paint = (now: number): void => {
    if (!this.view || this.seen.size === 0) return;
    this.frame = this.view.requestAnimationFrame(this.paint);
    if (now - this.last < 40) return;
    this.last = now;
    const still = this.view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [canvas, id] of this.canvases) {
      if (this.seen.has(canvas)) draw(canvas, this.shades().get(id) ?? dark, still ? 3 : now / 1000);
    }
  };
}

function draw(canvas: HTMLCanvasElement, shade: Shade, time: number): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const picture = context.createImageData(width, height);
  const color = new Float32Array(3);
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0; x < width; x++, at += 4) {
      shade(x / width, y / height, time, color);
      picture.data[at] = color[0] ?? 0;
      picture.data[at + 1] = color[1] ?? 0;
      picture.data[at + 2] = color[2] ?? 0;
      picture.data[at + 3] = 255;
    }
  }
  context.putImageData(picture, 0, 0);
}

/** A dye in light: brighter where the lamp is. */
function dye(color: string): Shade {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return (u, v, _time, out) => {
    const light = 1.18 - Math.hypot(u - 0.35, v - 0.3) * 0.62;
    out[0] = red * light;
    out[1] = green * light;
    out[2] = blue * light;
  };
}

/** Two pictures in waves: the count says how many, the softness how they meet. */
function waves(a: Shade, b: Shade, { count, soft }: { count: number; soft: number }): Shade {
  const other = new Float32Array(3);
  return (u, v, time, out) => {
    const bend = Math.sin(v * 5 + time * 0.7) * 0.07;
    const wave = Math.sin((u + v * 0.45 + bend) * count * Math.PI * 2 - time * 0.9);
    const share = Math.min(1, Math.max(0, 0.5 + wave / (0.15 + soft * 2)));
    a(u, v, time, out);
    b(u, v, time, other);
    for (let at = 0; at < 3; at++) out[at] = (out[at] ?? 0) * (1 - share) + (other[at] ?? 0) * share;
  };
}

/** A picture stirred around its middle. */
function swirl(a: Shade, turn: number): Shade {
  return (u, v, time, out) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const angle = turn * Math.max(0, 1 - Math.hypot(x, y) * 1.5) ** 2 * (4 + Math.sin(time * 0.4));
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    a(0.5 + x * cos - y * sin, 0.5 + x * sin + y * cos, time, out);
  };
}
