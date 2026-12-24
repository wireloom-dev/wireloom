import { NgComponentOutlet } from '@angular/common';
import { Component, signal } from '@angular/core';
import { Wireloom, type Node } from '@wireloom/core';
import { Devtools } from '@wireloom/devtools';

/** The Angular CLI replaces it with `false` in a production build, and drops what is behind it. */
declare const ngDevMode: unknown;

@Component({
  selector: 'app-editor-without-a-trace',
  imports: [NgComponentOutlet, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes">
      <ng-container [ngComponentOutlet]="devtools" />
    </wire-loom>
  `,
})
export class EditorWithoutATrace {
  protected readonly nodes = signal<Node[]>([]);
  protected readonly devtools = ngDevMode ? Devtools : null;
}
