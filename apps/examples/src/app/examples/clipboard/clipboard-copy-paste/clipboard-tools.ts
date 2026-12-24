import { Component } from '@angular/core';
import { injectClipboard } from '@wireloom/plugins/clipboard';

@Component({
  selector: 'app-clipboard-tools',
  template: `
    <button type="button" [disabled]="!clipboard.canCopy()" (click)="clipboard.copy()">copy</button>
    <button type="button" [disabled]="!clipboard.canCopy()" (click)="clipboard.cut()">cut</button>
    <button type="button" [disabled]="!clipboard.canPaste()" (click)="clipboard.paste()">paste</button>
    <button type="button" [disabled]="!clipboard.canCopy()" (click)="clipboard.duplicate()">duplicate</button>
  `,
})
export class ClipboardTools {
  protected readonly clipboard = injectClipboard();
}
