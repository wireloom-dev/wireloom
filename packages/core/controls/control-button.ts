import { Component, ViewEncapsulation, booleanAttribute, input } from '@angular/core';

/**
 * A button that looks like the ones of the controls. With a command it runs it, and it is disabled
 * while the command cannot run.
 *
 * @example
 * ```html
 * <wl-controls><wl-control-button command="selection.delete" ariaLabel="Delete">x</wl-control-button></wl-controls>
 * ```
 */
@Component({
  selector: 'wl-control-button',
  template: `<button
    type="button"
    class="angular-flow__controls-button"
    [disabled]="disabled()"
    [attr.aria-label]="ariaLabel()"
    [attr.title]="ariaLabel()"
  >
    <ng-content />
  </button>`,
  encapsulation: ViewEncapsulation.None,
})
export class ControlButton {
  /** The id of the command the button runs. */
  readonly command = input<string>();

  /** The input of the command. */
  readonly commandInput = input<unknown>();

  /**
   * Whether the button is disabled, also when its command could run.
   *
   * @default false
   */
  readonly disabled = input(false, { transform: booleanAttribute });

  /** The accessible name and the tooltip. The title of the command by default. */
  readonly ariaLabel = input<string>();
}
