import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Wireloom, Panel, type Node, type SnapGrid } from '@wireloom/core';
import { Background } from '@wireloom/core/background';

const panOnDragOptions: Readonly<Record<string, boolean | number[]>> = {
  true: true,
  false: false,
  '[1, 2]': [1, 2],
  '[0, 1, 2]': [0, 1, 2],
  '[2]': [2],
};

/**
 * How far the pointer has to move before a press is a drag, of a node (`nodeDragThreshold`) and of the pane
 * (`paneDragThreshold`). Both are bound to signals, so they change while the flow runs.
 */
@Component({
  selector: 'app-nodes-drag-threshold',
  imports: [Background, Panel, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom
        fitView
        [(nodes)]="nodes"
        [nodeDragThreshold]="nodeThreshold()"
        [paneDragThreshold]="paneThreshold()"
        [snapToGrid]="grid() > 0"
        [snapGrid]="snapGrid()"
        [selectionOnDrag]="selectionOnDrag()"
        [panOnDrag]="panOnDragValue()"
        (nodeClick)="log('node click: node ' + $event.node.id)"
        (paneClick)="log('pane click')"
        (paneContextMenu)="contextMenu($event)"
        (moveStart)="log('move start')"
        (moveEnd)="log('move end')"
        (selectionStart)="log('selection start')"
        (selectionEnd)="log('selection end')"
      >
        <wl-background [gap]="grid() || 20" />
        <wl-panel position="top-left" class="sheet">
          <label
            >nodeDragThreshold
            <input #node type="number" min="0" [value]="nodeThreshold()" (input)="nodeThreshold.set(+node.value)"
          /></label>
          <label
            >paneDragThreshold
            <input #pane type="number" min="0" [value]="paneThreshold()" (input)="paneThreshold.set(+pane.value)"
          /></label>
          <label
            >panOnDrag
            <select #pan (change)="panOnDrag.set(pan.value)">
              @for (option of options; track option) {
                <option [value]="option" [selected]="option === panOnDrag()">{{ option }}</option>
              }
            </select>
          </label>
          <label
            >selectionOnDrag
            <input #box type="checkbox" [checked]="selectionOnDrag()" (change)="selectionOnDrag.set(box.checked)"
          /></label>
          <label
            >snapGrid size (0 = off)
            <input #size type="number" min="0" [value]="grid()" (input)="grid.set(+size.value)"
          /></label>
          <button type="button" (click)="messages.set([])">clear</button>
          <ul aria-label="What the flow told">
            @for (message of messages(); track message.number) {
              <li>#{{ message.number }} {{ message.text }}</li>
            }
          </ul>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DragThreshold {
  protected readonly options = Object.keys(panOnDragOptions);
  protected readonly nodeThreshold = signal(1);
  protected readonly paneThreshold = signal(1);
  protected readonly selectionOnDrag = signal(true);
  protected readonly panOnDrag = signal('[1, 2]');
  protected readonly panOnDragValue = computed(() => panOnDragOptions[this.panOnDrag()] ?? true);
  protected readonly grid = signal(0);
  protected readonly snapGrid = computed((): SnapGrid => [this.grid() || 1, this.grid() || 1]);
  protected readonly messages = signal<readonly { number: number; text: string }[]>([]);
  private told = 0;

  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 0, y: 0 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 200, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 0, y: 200 } },
  ]);

  protected log(text: string): void {
    this.told++;
    this.messages.update((messages) => [{ number: this.told, text }, ...messages].slice(0, 10));
  }

  protected contextMenu(event: MouseEvent): void {
    event.preventDefault();
    this.log('pane context menu');
  }
}
