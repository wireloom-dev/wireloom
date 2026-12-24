import { Component, ViewEncapsulation, booleanAttribute, computed, inject, input } from '@angular/core';
import { FlowCommands } from '@wireloom/primitives';

/**
 * A button that looks like the ones of the controls. With a command it runs it, and it is disabled
 * while the command cannot run. Without one it is a plain button: listen to `(click)`.
 *
 * Its element takes no room, so a class or a style for the button has no effect on it.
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
    [disabled]="unavailable()"
    [attr.aria-label]="label()"
    [attr.title]="label()"
    (click)="run()"
  >
    <ng-content />
  </button>`,
  encapsulation: ViewEncapsulation.None,
  // The button is the flex item of the controls, as upstream.
  host: { style: 'display: contents' },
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

  // A button without a command works outside a flow too; one with a command is disabled there.
  private readonly commands = inject(FlowCommands, { optional: true });

  /** Whether the button cannot be pressed. */
  protected readonly unavailable = computed(() => {
    if (this.disabled()) return true;
    const command = this.command();
    return command !== undefined && this.commands?.canExecute(command)() !== true;
  });

  /** The accessible name and the tooltip that are shown. */
  protected readonly label = computed(() => {
    const label = this.ariaLabel();
    if (label !== undefined) return label;
    const command = this.commands?.list().find(({ id }) => id === this.command());
    return command?.title ?? command?.tool?.title;
  });

  /** Runs the command, when there is one. */
  protected run(): void {
    const command = this.command();
    if (command !== undefined) void this.commands?.execute(command, this.commandInput());
  }
}
