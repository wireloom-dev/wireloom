import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlClipboard, injectClipboard, type ClipboardFilter } from '@wireloom/plugins/clipboard';

@Component({
  selector: 'app-clipboard-buttons',
  template: `
    <button type="button" [disabled]="!clipboard.canCopy()" (click)="clipboard.copy()">Copy</button>
    <button type="button" [disabled]="!clipboard.canPaste()" (click)="clipboard.paste()">Paste</button>
  `,
})
export class ClipboardButtons {
  protected readonly clipboard = injectClipboard();
}

@Component({
  selector: 'app-editor-with-clipboard',
  imports: [ClipboardButtons, Panel, WlClipboard, Wireloom],
  template: `
    <wire-loom wlClipboard [clipboardFilter]="filter" [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left"><app-clipboard-buttons /></wl-panel>
    </wire-loom>
  `,
})
export class EditorWithClipboard {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'Copy me' } }]);
  protected readonly edges = signal<Edge[]>([]);

  /** What comes from another tab can be anything, so only nodes with a label get in. */
  protected readonly filter: ClipboardFilter = ({ nodes, edges }, outside) =>
    outside ? { nodes: nodes.filter(({ data }) => typeof data['label'] === 'string'), edges } : { nodes, edges };
}
