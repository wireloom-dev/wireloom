import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  inject,
  input,
  type WritableSignal,
} from '@angular/core';
import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectFlowRuntime } from '@wireloom/primitives';
import { look } from './look';
import { Workbench } from './workbench';

/**
 * The button of the developer tools, and what it opens.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-panel',
  imports: [Workbench],
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlNoDrag, WlNoKey, WlNoPan, WlNoWheel],
  host: { '[style]': 'look.panel' },
  template: `
    <button type="button" [style]="look.button" [attr.aria-expanded]="open()()" (click)="toggle()">
      Developer tools of {{ flowId() }}
    </button>
    @if (open()()) {
      <wl-devtools-workbench />
    }
  `,
})
export class DevtoolsPanel {
  readonly open = input.required<WritableSignal<boolean>>();

  protected readonly look = look;
  private readonly runtime = injectFlowRuntime();
  protected readonly flowId = this.runtime.options.get('id');

  constructor() {
    // As a panel of the kit: a press or a wheel over it does not reach the canvas.
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(this.runtime.elements.register(element, { kind: 'panel' }));
  }

  protected toggle(): void {
    this.open().update((open) => !open);
  }
}
