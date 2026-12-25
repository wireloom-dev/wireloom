import { Component, ViewEncapsulation, booleanAttribute, computed, inject, input } from '@angular/core';
import type { StyleDeclarations } from '@wireloom/kernel';
import { FlowAnnouncer, FlowCommands, toDeclarations } from '@wireloom/primitives';

/**
 * A button that looks like the ones of the controls. With a command it runs it, and it is disabled
 * while the command cannot run. Without one it is a plain button: listen to `(click)`.
 *
 * `class` and `style` go to the button. Its own element takes no room, so `[class.name]` and `[style.name]`, which
 * Angular writes there, have no effect.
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
    [class]="classes()"
    [style]="declarations()"
    [disabled]="unavailable()"
    [attr.aria-label]="label()"
    [attr.title]="label()"
    (click)="run()"
  >
    <ng-content />
  </button>`,
  encapsulation: ViewEncapsulation.None,
  // The button is the flex item of the controls, as upstream.
  host: { '[style.display]': '"contents"' },
})
export class ControlButton {
  /** Classes for the button. */
  readonly class = input<string>();

  /** Styles of the button, as a string or by name. */
  readonly style = input<StyleDeclarations>();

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

  /** The accessible name and the tooltip. By default the message `command.<id>`, or else the title of the command. */
  readonly ariaLabel = input<string>();

  // A button without a command works outside a flow too; one with a command is disabled there.
  private readonly commands = inject(FlowCommands, { optional: true });
  private readonly announcer = inject(FlowAnnouncer, { optional: true });

  /** `class` behind the class of upstream. */
  protected readonly classes = computed(() => `angular-flow__controls-button ${this.class() ?? ''}`);
  /** `style` as CSS declarations. */
  protected readonly declarations = computed(() => toDeclarations(this.style()));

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
    const id = this.command();
    const command = this.commands?.list().find((other) => other.id === id);
    return this.announcer?.messages()[`command.${id ?? ''}`] ?? command?.title ?? command?.tool?.title;
  });

  /** Runs the command, when there is one. */
  protected run(): void {
    const command = this.command();
    if (command !== undefined) void this.commands?.execute(command, this.commandInput());
  }
}
