import { Component } from '@angular/core';
import { injectGrouping } from '@wireloom/plugins/grouping';
import { injectHistory } from '@wireloom/plugins/history';

/** What can be done with the selected nodes. */
@Component({
  selector: 'app-grouping-tools',
  template: `
    <button type="button" [disabled]="!grouping.canCreate()" (click)="grouping.create()">group</button>
    <button type="button" [disabled]="!grouping.canDissolve()" (click)="grouping.dissolve()">ungroup</button>
    <button type="button" [disabled]="!grouping.canCollapse()" (click)="grouping.collapse()">collapse</button>
    <button type="button" [disabled]="!grouping.canExpand()" (click)="grouping.expand()">expand</button>
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
    <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">redo</button>
  `,
})
export class GroupingTools {
  protected readonly grouping = injectGrouping();
  protected readonly history = injectHistory();
}
