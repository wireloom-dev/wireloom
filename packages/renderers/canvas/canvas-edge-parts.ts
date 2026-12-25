import {
  Component,
  ElementRef,
  InjectionToken,
  TemplateRef,
  ViewEncapsulation,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { defaults, isSelectable, type HandleType, type Position } from '@wireloom/kernel';
import { FLOW_ID, FlowAnnouncer, WlEdgeView, WlReconnectAnchor, injectFlowRuntime } from '@wireloom/primitives';
import type { EdgeCursor } from './edge-cursor';

/** What the parts below show. Only they can inject it. */
export const EDGE_CURSOR = new InjectionToken<EdgeCursor>('wireloom canvas edge cursor');

/** The centre of the area at an end of an edge: beside the handle, as in the kit. */
function anchorAt(type: HandleType, x: number, y: number, side: Position, radius: number) {
  const shift = side === 'left' || side === 'top' ? -radius : radius;
  return side === 'left' || side === 'right' ? { type, x: x + shift, y } : { type, x, y: y + shift };
}

/**
 * What the canvas cannot be: the elements of the edges under the pointer and the keyboard, and the tab stop in front
 * of them. Their number does not grow with the graph. An element shows nothing but its focus, and has everything else
 * an edge in SVG has. The tab stop is to be seen while it has the focus, in the corner of the flow.
 *
 * The component is in no page. Its template is for the layer below the edges, where the outlet renders it.
 */
@Component({
  selector: 'wl-canvas-edge-parts',
  imports: [WlEdgeView, WlReconnectAnchor],
  template: `
    <ng-template>
      @if (cursor.count() > 0) {
        <div
          #stop
          role="group"
          tabindex="0"
          style="position: absolute; top: 0; left: 0; z-index: 1002; padding: 4px 8px; transform-origin: 0 0; background: Canvas; color: CanvasText; font-size: 12px; white-space: nowrap; pointer-events: none"
          [style.opacity]="cursor.isAtStop() ? 1 : 0"
          [style.transform]="corner()"
          [attr.aria-label]="name()"
          [attr.aria-describedby]="ids().stop"
        >
          {{ name() }}
        </div>
        <div hidden [id]="ids().stop">{{ cursor.messages.instructions }}</div>
      }
      <div hidden [id]="ids().edge">{{ messages()['edge.a11yDescription.default'] }}</div>
      @for (edge of shown(); track edge.id) {
        <svg style="position: absolute; overflow: visible; pointer-events: none">
          <g
            wlEdgeView
            #line="wlEdgeView"
            tabindex="-1"
            style="outline: none"
            [id]="edge.id"
            [style.cursor]="edge.cursor"
            [attr.role]="edge.role"
            [attr.aria-roledescription]="messages()['edge.ariaRoleDescription']"
            [attr.aria-label]="edge.label"
            [attr.aria-describedby]="ids().edge"
          >
            <path
              fill="none"
              stroke-opacity="0"
              [attr.pointer-events]="edge.pointed ? 'stroke' : 'none'"
              [attr.d]="line.path()"
              [attr.stroke-width]="edge.width"
            />
            @if (cursor.focusVisible() === edge.id) {
              <path
                fill="none"
                style="stroke: var(--xy-edge-stroke-selected, var(--xy-edge-stroke-selected-default, #555)); stroke-width: 3"
                [attr.d]="line.path()"
              />
            }
            @for (anchor of edge.anchors; track anchor.type) {
              <circle
                wlReconnectAnchor
                fill="none"
                style="cursor: move"
                [type]="anchor.type"
                (reconnectingChange)="cursor.reconnects(edge.id, $event)"
                [attr.pointer-events]="edge.pointed ? 'all' : 'none'"
                [attr.cx]="anchor.x"
                [attr.cy]="anchor.y"
                [attr.r]="radius()"
              />
            }
          </g>
        </svg>
      }
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class CanvasEdgeParts {
  private readonly flowId = inject(FLOW_ID);
  private readonly runtime = injectFlowRuntime();
  private readonly elementsSelectable = this.runtime.options.get('elementsSelectable');
  private readonly edgesReconnectable = this.runtime.options.get('edgesReconnectable');
  protected readonly radius = this.runtime.options.get('reconnectRadius');

  protected readonly cursor = inject(EDGE_CURSOR);
  protected readonly messages = inject(FlowAnnouncer).messages;
  protected readonly name = computed(() => this.cursor.messages.edges(this.cursor.count()));
  /** The ids of the texts that say what the keys do. */
  protected readonly ids = computed(() => {
    const id = `wl-canvas-edge-${this.flowId()}`;
    return { edge: id, stop: `${id}-stop` };
  });
  /** In the corner of the flow and as large as elsewhere, whatever the viewport does. */
  protected readonly corner = computed(() => {
    const { x, y, zoom } = this.runtime.viewport.viewport();
    return `scale(${String(1 / zoom)}) translate(${String(-x)}px, ${String(-y)}px)`;
  });

  /** The edges with an element, with the attributes of an edge in SVG as the kit writes them. */
  protected readonly shown = computed(() => {
    const { edges } = this.runtime;
    return this.cursor.shown().flatMap((id) => {
      const edge = edges.edge(id);
      if (!edge) return [];
      const { ariaLabel, source, target } = edge;
      // The ends that may be moved have an area for it.
      const ends = edge.reconnectable ?? this.edgesReconnectable();
      const at = ends ? edges.endpoints(id) : undefined;
      const radius = this.radius();
      return {
        id,
        pointed: this.cursor.pointed() === id,
        cursor: isSelectable(edge, this.elementsSelectable()) ? 'pointer' : null,
        role: edge.ariaRole ?? 'group',
        // An empty name is none, as in the kit.
        label:
          ariaLabel === undefined || ariaLabel === ''
            ? this.messages()['edge.ariaLabel']({ id, source, target })
            : ariaLabel,
        width: edge.interactionWidth ?? defaults.edgeInteractionWidth,
        anchors: at
          ? [
              anchorAt('source', at.sourceX, at.sourceY, at.sourcePosition, radius),
              anchorAt('target', at.targetX, at.targetY, at.targetPosition, radius),
            ].filter(({ type }) => ends === true || ends === type)
          : [],
      };
    });
  });

  /** What the layer below the edges shows. */
  readonly template = viewChild.required(TemplateRef);
  /** The tab stop. */
  readonly stop = viewChild<ElementRef<HTMLElement>>('stop');
}
