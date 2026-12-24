import { ApplicationRef, Component, Directive, ViewEncapsulation, signal, type Type } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import type { Edge, Node, NodeTypes } from '@wireloom/core';
import { injectFlowRuntime, type FlowRuntime } from '@wireloom/primitives';
import { injectExport, type FlowPicture } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** `a` joined to `b`, the archive far away. */
@Directive()
export abstract class Page {
  abstract readonly nodeTypes: NodeTypes;
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 10, y: 20 }, width: 100, height: 40, data: { label: 'A' } },
    { id: 'b', position: { x: 210, y: 120 }, width: 100, height: 40, data: { label: 'B' }, class: 'mine' },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly onlyVisible = signal(false);
}

@Component({ selector: 'app-inside', template: '', encapsulation: ViewEncapsulation.None })
export class Inside {
  readonly export = injectExport();
  readonly runtime = injectFlowRuntime();
}

/** Opens a page. `prepare` runs before its first render. */
export async function open<T extends Page>(type: Type<T>, prepare: (page: T) => void = () => undefined) {
  document.body.replaceChildren(document.createElement('app-root'));
  const app = await bootstrapApplication(type);
  const [component] = app.components;
  const page = component?.instance as T;
  prepare(page);
  const settle = async () => {
    await app.injector.get(ApplicationRef).whenStable();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
  await settle();
  const root = document.querySelector<HTMLElement>('wire-loom');
  const element = document.querySelector('app-inside');
  const inside = insideOf(element);
  if (!inside || !root) throw new Error('No flow.');
  await expect
    .poll(() =>
      page.nodes().every(({ measured, hidden }) => measured !== undefined || hidden === true || page.onlyVisible()),
    )
    .toBe(true);
  await settle();
  const runtime: FlowRuntime = inside.runtime;
  return { app, page, root, settle, runtime, export: inside.export };
}

declare const ng: { getComponent(element: Element | null): Inside | null };
const insideOf = (element: Element | null): Inside | null => ng.getComponent(element);

/** Reads a picture as a document, which fails when it is no XML. */
export async function read({ blob }: FlowPicture) {
  const text = await blob.text();
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
  expect(svg.querySelector('parsererror')?.textContent).toBeUndefined();
  return { text, svg, words: svg.querySelector('foreignObject')?.textContent ?? '' };
}

/** The colours of some points of a PNG, as `r,g,b,a`. */
export async function colorsOf({ blob }: FlowPicture, ...points: readonly (readonly [number, number])[]) {
  const bitmap = await createImageBitmap(blob);
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
  if (!context) throw new Error('No canvas.');
  context.drawImage(bitmap, 0, 0);
  return {
    size: [bitmap.width, bitmap.height],
    colors: points.map(([x, y]) => context.getImageData(x, y, 1, 1).data.join(',')),
  };
}
