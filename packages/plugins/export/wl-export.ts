import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Directive, ElementRef, PLATFORM_ID, inject, signal, untracked } from '@angular/core';
import { injectFlowRuntime, type Unregister } from '@wireloom/primitives';
import { drawPicture, type Drawing } from './draw-picture';
import { Exports } from './exports';
import type { FlowExport, FlowPicture, PictureOptions, PngOptions } from './flow-export';
import { rasterize } from './rasterize';

/** How often to look whether the rest of a diagram is rendered and measured: two seconds in all. */
const patience = 120;

/** The options that can be changed without their inputs. */
const interactivity = ['nodesDraggable', 'nodesConnectable', 'elementsSelectable'] as const;

/**
 * Makes SVG and PNG files of the flow it is on. Use it with `injectExport()`, or in the template with
 * `#export="wlExport"`.
 *
 * It is on the flow itself, also inside `<wl-flow-provider>`.
 *
 * @example
 * ```html
 * <wire-loom wlExport #export="wlExport" [(nodes)]="nodes" [(edges)]="edges" />
 * <button type="button" (click)="save(export.toPng())">Export</button>
 * ```
 */
@Directive({ selector: 'wire-loom[wlExport], [wlFlow][wlExport]', exportAs: 'wlExport' })
export class WlExport implements FlowExport {
  private readonly runtime = injectFlowRuntime();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly view = isPlatformBrowser(inject(PLATFORM_ID)) ? inject(DOCUMENT).defaultView : null;
  private ended = false;
  /** While pictures need the whole diagram on the page: how many, and what ends that. */
  private whole: { users: number; readonly end: Unregister } | undefined;

  constructor() {
    const registered = inject(Exports).of(this.runtime.commands);
    registered.set(this);
    inject(DestroyRef).onDestroy(() => {
      this.ended = true;
      registered.update((current) => (current === this ? undefined : current));
    });
  }

  /** Makes an SVG file, for browsers. Rejected on the server and when there is nothing to show. */
  async toSvg(options: PictureOptions = {}): Promise<FlowPicture> {
    const { text, ...picture } = await this.draw(options);
    return { ...picture, blob: new Blob([text], { type: 'image/svg+xml' }) };
  }

  /** Makes a PNG file. Rejected on the server, when there is nothing to show, and when it would be too large. */
  async toPng({ pixelRatio, ...options }: PngOptions = {}): Promise<FlowPicture> {
    const drawing = await this.draw(options);
    const ratio = pixelRatio ?? this.view?.devicePixelRatio ?? 1;
    const blob = await rasterize(this.element.ownerDocument, drawing, ratio, (delay) => this.wait(delay));
    const { width, height, problems } = drawing;
    return { width, height, problems, blob };
  }

  private async draw(options: PictureOptions): Promise<Drawing> {
    const { view, runtime } = this;
    if (!view) throw new Error('A picture needs a browser. The guide has a recipe for the server.');
    const end = options.area === 'visible' ? undefined : await this.renderWhole();
    let drawing: Promise<Drawing>;
    try {
      if (this.ended) throw new Error('The flow is gone.');
      // What it reads from the page, it reads before it returns the promise.
      drawing = untracked(() => drawPicture(this.element, runtime, view, options));
    } finally {
      end?.();
    }
    const result = await drawing;
    const missing = result.problems.map(({ kind, name }) => `${kind} "${name}"`);
    if (missing.length > 0) {
      const more = missing.length > 5 ? ` and ${String(missing.length - 5)} more` : '';
      runtime.diagnostics.report('export', `A picture is without ${missing.slice(0, 5).join(', ')}${more}.`);
    }
    return result;
  }

  /**
   * Waits until the diagram is on the page. With `onlyRenderVisibleElements` most of it is not, so for as long as it
   * is copied, all of it is rendered.
   *
   * @returns what ends that
   */
  private async renderWhole(): Promise<Unregister> {
    const { options } = this.runtime;
    if (untracked(options.get('onlyRenderVisibleElements'))) {
      this.whole = { users: 0, end: options.connect({ onlyRenderVisibleElements: signal(false) }) };
    }
    const { whole } = this;
    if (whole) whole.users += 1;
    for (let turn = 0; turn < patience && !this.ended && !untracked(() => this.isWhole()); turn += 1) {
      await this.wait(16);
    }
    return () => {
      if (!whole || (whole.users -= 1) > 0) return;
      this.whole = undefined;
      // Whoever leaves the options also takes back what a lock button has set.
      const locks = untracked(() =>
        Object.fromEntries(interactivity.map((name) => [name, options.get(name)()] as const)),
      );
      whole.end();
      options.setInteractivity(locks);
    };
  }

  private wait(delay: number): Promise<void> {
    return new Promise((resolve) => {
      this.runtime.clock.timeout(() => {
        resolve();
      }, delay);
    });
  }

  /** Whether all there is to see is on the page. */
  private isWhole(): boolean {
    const { nodes, edges, elements, edgeLayer } = this.runtime;
    const hidden = new Set(nodes.hiddenIds());
    return (
      nodes.ids().every((id) => hidden.has(id) || (nodes.measured(id) && elements.elementOf('node', id))) &&
      edges.list().every((edge) => {
        const { id } = edge;
        return (
          edge.hidden === true ||
          !edges.endpoints(id) ||
          elements.elementOf('edge', id) !== null ||
          edgeLayer.draws(edge)
        );
      })
    );
  }
}
