import { Component, Directive, Injector, ViewContainerRef, ViewEncapsulation, computed, inject } from '@angular/core';
import { WlPortal, injectFlowRuntime } from '@wireloom/core';

/** A frame around the selected nodes. It is in the viewport, so it moves and scales with the nodes. */
@Component({
  selector: 'app-selection-frame-view',
  imports: [WlPortal],
  template: `
    <ng-container *wlPortal="'viewport-back'">
      @if (box(); as box) {
        <div
          aria-hidden="true"
          style="position: absolute; border: 1px dashed; pointer-events: none"
          [style.translate]="box.x + 'px ' + box.y + 'px'"
          [style.width.px]="box.width"
          [style.height.px]="box.height"
        ></div>
      }
    </ng-container>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
class SelectionFrameView {
  private readonly nodes = injectFlowRuntime().nodes;
  protected readonly box = computed(() => {
    const ids = this.nodes.selectedIds();
    return ids.length > 1 ? this.nodes.getNodesBounds(ids) : null;
  });
}

/** A directive has no template, so it makes a component, which finds the flow through its injector. */
@Directive({ selector: 'wire-loom[appSelectionFrame], [wlFlow][appSelectionFrame]' })
export class SelectionFrame {
  constructor() {
    inject(ViewContainerRef).createComponent(SelectionFrameView, { injector: inject(Injector) });
  }
}
