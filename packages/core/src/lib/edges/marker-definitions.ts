import { Component, ViewEncapsulation, computed, effect, inject, untracked } from '@angular/core';
import { describeMarker, errorMessages } from '@wireloom/kernel';
import { EdgesState, FlowDiagnostics } from '@wireloom/primitives';

/** The marker definitions the edges refer to, each once per flow. */
@Component({
  selector: 'svg[wlKitMarkers]',
  template: `
    <svg:defs>
      @for (marker of shapes(); track marker.id) {
        <svg:marker
          class="angular-flow__arrowhead"
          viewBox="-10 -10 20 20"
          refX="0"
          refY="0"
          [attr.id]="marker.id"
          [attr.markerWidth]="marker.width"
          [attr.markerHeight]="marker.height"
          [attr.markerUnits]="marker.markerUnits"
          [attr.orient]="marker.orient"
        >
          <svg:polyline
            stroke-linecap="round"
            stroke-linejoin="round"
            [class]="marker.type"
            [attr.points]="marker.outline"
            [attr.fill]="marker.filled ? null : 'none'"
            [style.stroke-width]="marker.strokeWidth"
            [style.stroke]="marker.color"
            [style.fill]="marker.filled ? marker.color : null"
          />
        </svg:marker>
      }
    </svg:defs>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__marker', 'aria-hidden': 'true' },
})
export class MarkerDefinitions {
  private readonly markers = inject(EdgesState).markers;

  protected readonly shapes = computed(() =>
    this.markers().flatMap((marker) => {
      const shape = describeMarker(marker);
      if (!shape) return [];
      const outline = shape.points.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ');
      return [{ ...shape, id: marker.id, type: marker.type, outline }];
    }),
  );

  constructor() {
    const diagnostics = inject(FlowDiagnostics);
    effect(() => {
      const unknown = this.markers().filter((marker) => !describeMarker(marker));
      untracked(() => {
        for (const { type } of unknown) diagnostics.report('009', errorMessages.error009(type));
      });
    });
  }
}
