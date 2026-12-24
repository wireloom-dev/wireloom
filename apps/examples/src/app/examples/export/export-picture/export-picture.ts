import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ViewEncapsulation, inject, signal } from '@angular/core';
import { Panel, Wireloom, provideFlow, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { WlExport, injectExport, type FlowPicture } from '@wireloom/plugins/export';
import { ServiceNode } from '../service-node';
import { services, uses } from '../services';

/** A picture with an address for an image and a link. */
interface Shown extends FlowPicture {
  readonly url: string;
  readonly file: string;
}

/**
 * Pictures of a flow, which appear on the right. The archive is far away: with "render only what is visible" it is not
 * on the page until you go there or export the whole diagram.
 */
@Component({
  selector: 'app-export-picture',
  imports: [Background, Controls, MiniMap, Panel, WlExport, Wireloom],
  providers: [provideFlow()],
  template: `<div class="export-page">
    <svg class="markers" aria-hidden="true">
      <defs>
        <marker id="app-diamond" viewBox="-6 -6 12 12" markerWidth="12" markerHeight="12" orient="auto">
          <path d="M-5 0 0-4 5 0 0 4z" fill="#7c3aed" />
        </marker>
      </defs>
    </svg>
    <wire-loom
      wlExport
      [onlyRenderVisibleElements]="onlyVisible()"
      [nodeTypes]="nodeTypes"
      [defaultNodes]="services"
      [defaultEdges]="uses"
    >
      <wl-background />
      <wl-controls />
      <wl-minimap />
      <wl-panel position="top-left">Not in the picture</wl-panel>
    </wire-loom>
    <aside>
      <label>
        <input type="checkbox" [checked]="onlyVisible()" (change)="onlyVisible.set(!onlyVisible())" />
        render only what is visible
      </label>
      <button type="button" (click)="make('png')">whole as PNG</button>
      <button type="button" (click)="make('svg')">whole as SVG</button>
      <button type="button" (click)="make('visible')">visible part as SVG</button>
      <output>
        @if (picture(); as shown) {
          <img [src]="shown.url" alt="The exported diagram" />
          <p>
            {{ shown.width }} × {{ shown.height }}, {{ shown.blob.size }} bytes, {{ shown.problems.length }} problems
          </p>
          <a [href]="shown.url" [download]="shown.file">Save {{ shown.file }}</a>
        } @else {
          {{ message() }}
        }
      </output>
    </aside>
  </div>`,
  styleUrl: '../export.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ExportPicture {
  private readonly export = injectExport();
  private readonly view = inject(DOCUMENT).defaultView;

  protected readonly nodeTypes: NodeTypes = { service: ServiceNode };
  protected readonly services = services();
  protected readonly uses = uses();
  protected readonly onlyVisible = signal(false);
  protected readonly picture = signal<Shown | undefined>(undefined);
  protected readonly message = signal('No picture yet.');

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.release();
    });
  }

  protected async make(what: 'png' | 'svg' | 'visible'): Promise<void> {
    try {
      const picture =
        what === 'png'
          ? await this.export.toPng({ background: 'white', pixelRatio: 2 })
          : await this.export.toSvg({ area: what === 'svg' ? 'diagram' : 'visible' });
      this.release();
      this.picture.set({
        ...picture,
        url: URL.createObjectURL(picture.blob),
        file: what === 'png' ? 'diagram.png' : 'diagram.svg',
      });
    } catch (error) {
      this.message.set(String(error));
    }
  }

  /** An address keeps its file in memory until it is given back. */
  private release(): void {
    const url = this.picture()?.url;
    if (url !== undefined && this.view) URL.revokeObjectURL(url);
    this.picture.set(undefined);
  }
}
