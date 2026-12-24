import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type OnBeforeDelete } from '@wireloom/core';
import { Background } from '@wireloom/core/background';

/**
 * Nothing is deleted before the user says so: `beforeDelete` is asynchronous and waits for a dialog. It is asked
 * once per deletion, with a node and its edges together. Select something and press Backspace.
 */
@Component({
  selector: 'app-confirm-delete',
  imports: [Background, Panel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [beforeDelete]="confirm" fitView [fitViewOptions]="{ maxZoom: 1.5 }">
      <wl-background />
      <wl-panel position="top-left">{{ nodes().length }} nodes, {{ edges().length }} edges</wl-panel>
    </wire-loom>
    <dialog #dialog aria-labelledby="question" (close)="answer(dialog.returnValue === 'delete')">
      <form method="dialog">
        <p id="question">{{ question() }}</p>
        <button value="delete">Delete</button>
        <button value="keep" autofocus>Keep</button>
      </form>
    </dialog>
  `,
})
export default class ConfirmDelete {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private answer_: ((yes: boolean) => void) | undefined;

  protected readonly question = signal('');
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  protected readonly confirm: OnBeforeDelete = ({ nodes, edges }) => {
    this.question.set(`Delete ${String(nodes.length)} nodes and ${String(edges.length)} edges?`);
    const dialog = this.dialog().nativeElement;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise<boolean>((resolve) => (this.answer_ = resolve));
  };

  protected answer(yes: boolean): void {
    this.answer_?.(yes);
    this.answer_ = undefined;
  }
}
