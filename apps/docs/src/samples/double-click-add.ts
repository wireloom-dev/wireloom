import { Component, signal } from '@angular/core';
import {
  Wireloom,
  gesturePriorities,
  injectFlow,
  provideFlowGesture,
  type FlowGesture,
  type Node,
  type TargetEvent,
} from '@wireloom/core';

/** A double click on the empty canvas adds a node where it happened. */
export class DoubleClickAdd implements FlowGesture {
  readonly name = 'double-click-add';
  // Asked before the double click that zooms.
  readonly priority = gesturePriorities['double-click-zoom'] + 1;

  // The flow creates the gesture in its injection context, so `inject` functions work here.
  private readonly flow = injectFlow();

  doubleClick(event: TargetEvent): boolean {
    if (event.target.part.kind !== 'pane') return false;
    // The event has the point on the screen; the flow turns it into flow coordinates.
    const position = this.flow.screenToFlowPosition({ x: event.event.clientX, y: event.event.clientY });
    this.flow.addNodes({ id: crypto.randomUUID(), position, data: { label: 'New' } });
    return true;
  }
}

@Component({
  selector: 'app-sketch-pad',
  imports: [Wireloom],
  providers: [provideFlowGesture(DoubleClickAdd)],
  template: `<wire-loom [(nodes)]="nodes" />`,
})
export class SketchPad {
  protected readonly nodes = signal<Node[]>([]);
}
