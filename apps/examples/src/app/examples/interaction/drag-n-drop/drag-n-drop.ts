import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { Wireloom, injectFlow, provideFlow, type Edge, type Node, type XYPosition } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';

const FORMAT = 'application/wireloom';

/**
 * New nodes from a palette: drag one onto the canvas, or press it to add one in the middle. The place of a drop
 * becomes a position of the flow with `screenToFlowPosition`.
 */
@Component({
  selector: 'app-drag-n-drop',
  imports: [Controls, Wireloom],
  // The palette and the drop are outside the flow element and talk to the flow.
  providers: [provideFlow()],
  template: `
    <div class="layout">
      <wire-loom
        #canvas
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeOrigin]="[0.5, 0.5]"
        (dragover)="allow($event)"
        (drop)="drop($event)"
      >
        <wl-controls />
      </wire-loom>
      <aside aria-label="Palette">
        <p>Drag a node onto the canvas.</p>
        @for (type of types; track type) {
          <button type="button" draggable="true" (dragstart)="start($event, type)" (click)="addInTheMiddle(type)">
            {{ type }} node
          </button>
        }
      </aside>
    </div>
  `,
  styles: `
    .layout {
      display: flex;
      height: 100%;
    }
    wire-loom {
      flex: 1;
      min-width: 0;
    }
    aside {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 180px;
      padding: 8px;
      border-left: 1px solid #ddd;
    }
    button {
      padding: 8px;
      cursor: grab;
    }
  `,
})
export default class DragNDrop {
  private readonly flow = injectFlow();
  private readonly canvas = viewChild.required('canvas', { read: ElementRef<HTMLElement> });
  private added = 0;

  protected readonly types = ['input', 'default', 'output'];
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'input node' }, position: { x: 250, y: 50 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  protected start(event: DragEvent, type: string): void {
    event.dataTransfer?.setData(FORMAT, type);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected allow(event: DragEvent): void {
    // Only what comes from the palette may be dropped.
    if (event.dataTransfer?.types.includes(FORMAT)) event.preventDefault();
  }

  protected drop(event: DragEvent): void {
    const type = event.dataTransfer?.getData(FORMAT);
    if (!type || !this.types.includes(type)) return;
    event.preventDefault();
    this.add(type, { x: event.clientX, y: event.clientY });
  }

  protected addInTheMiddle(type: string): void {
    const { x, y, width, height } = (this.canvas().nativeElement as HTMLElement).getBoundingClientRect();
    this.add(type, { x: x + width / 2, y: y + height / 2 });
  }

  private add(type: string, at: XYPosition): void {
    const position = this.flow.screenToFlowPosition(at);
    this.added++;
    this.flow.addNodes({ id: `added-${String(this.added)}`, type, position, data: { label: `${type} node` } });
  }
}
