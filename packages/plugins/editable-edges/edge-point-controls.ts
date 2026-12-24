import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { WlNoDrag, WlNoPan, WlPortal, injectFlowRuntime } from '@wireloom/primitives';
import type { EdgePoints } from './edge-points';
import { partOf, type EdgeSlot } from './slots';

/** Says which control an element is, so the gesture finds it. */
@Directive({ selector: 'button[wlEdgePointControl]', hostDirectives: [WlNoDrag, WlNoPan] })
export class EdgePointControl {
  readonly wlEdgePointControl = input.required<EdgeSlot>();
  readonly element = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;

  constructor() {
    const { elements } = injectFlowRuntime();
    inject(DestroyRef).onDestroy(elements.register(this.element, () => partOf(this.wlEdgePointControl())));
  }
}

/** Pixels of the screen a pointer has to hit, for a mouse and for a finger. */
const [fine, coarse] = [24, 44];

/**
 * The controls of the selected edge: buttons above everything else that moves with the viewport, in the order of the
 * line, as large at every zoom. A button is told apart by its place and not by its point. So the one a drag holds
 * stays when the drag adds a point, and with it the drag.
 */
@Component({
  selector: 'wl-edge-point-controls',
  imports: [EdgePointControl, WlPortal],
  template: `
    <ng-container *wlPortal="'viewport-front'">
      @if (controls(); as all) {
        <div
          role="group"
          class="wl-edge-points"
          [attr.aria-label]="all.label"
          style="position: absolute; left: 0; top: 0; z-index: 2147483647"
        >
          <span hidden [id]="helpId()">{{ points().labels().help }}</span>
          @for (control of all.controls; track $index) {
            <button
              type="button"
              [wlEdgePointControl]="control.slot"
              [class]="'wl-edge-point wl-edge-point-' + control.slot.kind"
              [attr.aria-label]="control.label"
              [attr.aria-describedby]="control.isPoint ? helpId() : null"
              [attr.tabindex]="points().focusable() ? null : -1"
              style="position: absolute; left: 0; top: 0; transform-origin: 0 0; display: grid; place-items: center; margin: 0; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--wl-edge-point-color, var(--xy-theme-selected, #0059dc)); pointer-events: all; touch-action: none; cursor: grab"
              [style.width.px]="size()"
              [style.height.px]="size()"
              [style.z-index]="control.isPoint ? 1 : 0"
              [style.transform]="control.transform"
            >
              <span
                style="box-sizing: border-box; border: 2px solid; border-radius: 50%"
                [style.width.px]="control.isPoint ? 12 : 8"
                [style.height.px]="control.isPoint ? 12 : 8"
                [style.background]="control.isPoint ? 'currentColor' : 'var(--xy-background-color, #fff)'"
              ></span>
            </button>
          }
        </div>
      }
    </ng-container>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
export class EdgePointControls {
  readonly points = input.required<EdgePoints>();

  private readonly viewport = injectFlowRuntime().viewport.viewport;
  private readonly buttons = viewChildren(EdgePointControl);
  private readonly zoom = computed(() => this.viewport().zoom);
  protected readonly size = signal(fine);
  protected readonly helpId = computed(() => `wl-edge-point-help-${this.points().flowId()}`);

  protected readonly controls = computed(() => {
    const points = this.points();
    const shown = points.shown();
    if (!shown) return null;
    const { edge, slots } = shown;
    const labels = points.labels();
    const count = Math.floor(slots.length / 2);
    const scale = String(1 / this.zoom());
    return {
      label: labels.group(edge),
      controls: slots.map(({ kind, index, at }) => ({
        slot: { edge: edge.id, kind, index },
        isPoint: kind === 'point',
        label: kind === 'point' ? labels.point(index + 1, count) : labels.add(index + 1),
        transform: `translate(${String(at.x)}px, ${String(at.y)}px) scale(${scale}) translate(-50%, -50%)`,
      })),
    };
  });

  constructor() {
    const document = inject(DOCUMENT);
    afterNextRender(() => {
      const { defaultView: view } = document;
      if (view && 'matchMedia' in view && view.matchMedia('(pointer: coarse)').matches) this.size.set(coarse);
    });
    afterRenderEffect(() => {
      const wanted = this.points().wanted();
      if (wanted) this.buttons()[wanted.order]?.element.focus({ preventScroll: true });
    });
  }
}
