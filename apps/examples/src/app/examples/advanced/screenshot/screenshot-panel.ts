import { Component, signal } from '@angular/core';
import { Panel, injectFlow } from '@wireloom/core';
import { picture } from './picture';

/** Makes the picture when asked, shows it and offers it for download. */
@Component({
  selector: 'app-screenshot-panel',
  imports: [Panel],
  template: `
    <wl-panel position="top-center" class="shot">
      <button type="button" (click)="capture()">Screenshot</button>
      @if (url(); as url) {
        <a [href]="url" download="flow.svg">download flow.svg</a>
        <img [src]="url" alt="Picture of the flow" />
      }
    </wl-panel>
  `,
})
export class ScreenshotPanel {
  private readonly flow = injectFlow();

  protected readonly url = signal('');

  protected capture(): void {
    const nodes = this.flow.getNodes().filter((node) => !node.hidden);
    const internal = nodes.flatMap(({ id }) => this.flow.getInternalNode(id) ?? []);
    const svg = picture(internal, this.flow.getEdges(), this.flow.getNodesBounds(nodes));
    this.url.set(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  }
}
