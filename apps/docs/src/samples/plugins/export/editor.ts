import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlExport, injectExport, type FlowPicture } from '@wireloom/plugins/export';

@Component({
  selector: 'app-export-buttons',
  template: `
    <button type="button" (click)="save('diagram.png', export.toPng({ background: 'white', pixelRatio: 2 }))">PNG</button>
    <button type="button" (click)="save('diagram.svg', export.toSvg())">SVG</button>
    {{ message() }}
  `,
})
export class ExportButtons {
  protected readonly export = injectExport();
  protected readonly message = signal('');

  protected async save(name: string, making: Promise<FlowPicture>): Promise<void> {
    try {
      const { blob, problems } = await making;
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      link.click();
      URL.revokeObjectURL(link.href);
      this.message.set(problems.length > 0 ? `Without ${problems.map(({ name: what }) => what).join(', ')}` : '');
    } catch (error) {
      this.message.set(String(error));
    }
  }
}

@Component({
  selector: 'app-editor-with-export',
  imports: [ExportButtons, Panel, WlExport, Wireloom],
  template: `
    <wire-loom wlExport [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left"><app-export-buttons /></wl-panel>
    </wire-loom>
  `,
})
export class EditorWithExport {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Take' } },
    { id: 'b', position: { x: 80, y: 120 }, data: { label: 'a picture' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}
