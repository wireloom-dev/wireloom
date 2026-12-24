import { Component, computed, signal } from '@angular/core';
import {
  BaseEdge,
  EdgeLabelRenderer,
  WlNoDrag,
  WlNoPan,
  getBezierPath,
  injectEdgeContext,
  injectNode,
  type Edge,
} from '@wireloom/core';

export type TextEdge = Edge<{ text: string }>;

/** The path, the middle of it, and whether one of the two nodes is being dragged. */
function injectCurve() {
  const edge = injectEdgeContext<TextEdge>();
  const source = injectNode(edge.source);
  const target = injectNode(edge.target);
  const curve = computed(() => {
    const [path, x, y] = getBezierPath({
      sourceX: edge.sourceX(),
      sourceY: edge.sourceY(),
      sourcePosition: edge.sourcePosition(),
      targetX: edge.targetX(),
      targetY: edge.targetY(),
      targetPosition: edge.targetPosition(),
    });
    return { path, place: `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px)` };
  });
  const dragging = computed(() => source()?.dragging === true || target()?.dragging === true);
  return { edge, curve, dragging };
}

/** A label with a field and a button in it: they need `wlNoDrag` and `wlNoPan` and take the pointer. */
@Component({
  selector: 'g[appInputEdge]',
  imports: [BaseEdge, EdgeLabelRenderer, WlNoDrag, WlNoPan],
  template: `
    <svg:g wlBaseEdge [path]="curve().path" />
    <wl-edge-label-renderer>
      <div class="box" wlNoDrag wlNoPan [style.transform]="curve().place" [style.z-index]="dragging() ? 10 : 0">
        {{ edge.data()?.text }}
        <input [attr.aria-label]="'Message for ' + edge.data()?.text" #message />
        <button type="button" (click)="sent.set(message.value)">Send</button>
        @if (sent() !== null) {
          <output>sent "{{ sent() }}"</output>
        }
      </div>
    </wl-edge-label-renderer>
  `,
  styles: `
    .box {
      position: absolute;
      pointer-events: all;
      display: grid;
      gap: 4px;
      padding: 10px;
      background: #ffcc00;
      color: #222;
    }
  `,
})
export class InputEdge {
  private readonly parts = injectCurve();
  protected readonly edge = this.parts.edge;
  protected readonly curve = this.parts.curve;
  protected readonly dragging = this.parts.dragging;
  protected readonly sent = signal<string | null>(null);
}

/** A label that only shows text, above the other labels while one of its nodes is dragged. */
@Component({
  selector: 'g[appTextEdge]',
  imports: [BaseEdge, EdgeLabelRenderer],
  template: `
    <svg:g wlBaseEdge [path]="curve().path" />
    <wl-edge-label-renderer>
      <div class="box" [style.transform]="curve().place" [style.z-index]="dragging() ? 10 : 0">
        {{ edge.data()?.text }}
      </div>
    </wl-edge-label-renderer>
  `,
  styles: `
    .box {
      position: absolute;
      padding: 5px;
      border: 1px solid #555;
      background: white;
      color: #222;
    }
  `,
})
export class BoxEdge {
  private readonly parts = injectCurve();
  protected readonly edge = this.parts.edge;
  protected readonly curve = this.parts.curve;
  protected readonly dragging = this.parts.dragging;
}
