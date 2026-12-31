import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  type Signal,
} from '@angular/core';
import { injectPartInputs, type PartInputs } from '@wireloom/core';
import type { FitViewOptions, PanelPosition } from '@wireloom/kernel';
import {
  ElementRegistry,
  FlowAnnouncer,
  FlowCommands,
  FlowOptions,
  ViewportState,
  type FlowCommandInput,
  type FlowMessages,
} from '@wireloom/primitives';

/**
 * Puts content of `<wl-controls>` before the built-in buttons.
 *
 * @example
 * ```html
 * <wl-controls><wl-control-button wlControlsBefore command="history.undo">u</wl-control-button></wl-controls>
 * ```
 */
@Directive({ selector: '[wlControlsBefore]' })
export class WlControlsBefore {}

/*
 * The buttons, their classes and their icons are those of React Flow,
 * packages/react/src/additional-components/Controls at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/**
 * Buttons to zoom, to fit the view and to lock the flow, each of which runs a command. Content follows
 * the buttons; what has `wlControlsBefore` comes before them.
 *
 * The button that locks turns `nodesDraggable`, `nodesConnectable` and `elementsSelectable` on or off
 * together.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes"><wl-controls position="top-right" /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-controls',
  template: `
    <ng-content select="[wlControlsBefore]" />
    @if (given.showZoom()) {
      <button
        type="button"
        class="angular-flow__controls-button angular-flow__controls-zoomin"
        [disabled]="!canZoomIn()"
        [attr.aria-label]="messages()['controls.zoomIn.ariaLabel']"
        [attr.title]="messages()['controls.zoomIn.ariaLabel']"
        (click)="pressZoomIn()"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
          <path d="M32 18.133H18.133V32h-4.266V18.133H0v-4.266h13.867V0h4.266v13.867H32z" />
        </svg>
      </button>
      <button
        type="button"
        class="angular-flow__controls-button angular-flow__controls-zoomout"
        [disabled]="!canZoomOut()"
        [attr.aria-label]="messages()['controls.zoomOut.ariaLabel']"
        [attr.title]="messages()['controls.zoomOut.ariaLabel']"
        (click)="pressZoomOut()"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 5"><path d="M0 0h32v4.2H0z" /></svg>
      </button>
    }
    @if (given.showFitView()) {
      <button
        type="button"
        class="angular-flow__controls-button angular-flow__controls-fitview"
        [disabled]="!canFitView()"
        [attr.aria-label]="messages()['controls.fitView.ariaLabel']"
        [attr.title]="messages()['controls.fitView.ariaLabel']"
        (click)="pressFitView()"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 30">
          <path
            d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z"
          />
        </svg>
      </button>
    }
    @if (given.showInteractive()) {
      <button
        type="button"
        class="angular-flow__controls-button angular-flow__controls-interactive"
        [disabled]="!canSetInteractive()"
        [attr.aria-pressed]="interactive()"
        [attr.aria-label]="messages()['controls.interactive.ariaLabel']"
        [attr.title]="messages()['controls.interactive.ariaLabel']"
        (click)="toggleInteractive()"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 32">
          <path [attr.d]="lock()" />
        </svg>
      </button>
    }
    <ng-content />
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    // Without a role an element may not have a name.
    role: 'group',
    'data-testid': 'wl__controls',
    '[attr.aria-label]': "given.ariaLabel() ?? messages()['controls.ariaLabel']",
    // No static class, which would take away the sides while the element hydrates; see `Panel`.
    '[class]': "'angular-flow__panel angular-flow__controls ' + sides()",
    '[class.horizontal]': "given.orientation() === 'horizontal'",
    '[class.vertical]': "given.orientation() === 'vertical'",
    '[style.display]': "given.hidden?.() ? 'none' : null",
  },
})
export class Controls {
  /**
   * Whether there are buttons to zoom.
   *
   * @default true
   */
  readonly showZoom = input(true, { transform: booleanAttribute });

  /**
   * Whether there is a button to fit the view.
   *
   * @default true
   */
  readonly showFitView = input(true, { transform: booleanAttribute });

  /**
   * Whether there is a button that turns dragging, connecting and selecting on and off.
   *
   * @default true
   */
  readonly showInteractive = input(true, { transform: booleanAttribute });

  /** Options of the button to fit the view. */
  readonly fitViewOptions = input<FitViewOptions>();

  /**
   * Where the controls are.
   *
   * @default 'bottom-left'
   */
  readonly position = input<PanelPosition>('bottom-left');

  /**
   * How the buttons are arranged.
   *
   * @default 'vertical'
   */
  readonly orientation = input<'horizontal' | 'vertical'>('vertical');

  /** The accessible name of the group. From the messages by default. */
  readonly ariaLabel = input<string>();

  /** The button to zoom in was pressed. */
  readonly zoomIn = output();

  /** The button to zoom out was pressed. */
  readonly zoomOut = output();

  /** The button to fit the view was pressed. */
  readonly fitView = output();

  /** The flow was locked or unlocked with the button. */
  readonly interactiveChange = output<boolean>();

  /** What it shows: the inputs, unless an agent has changed them. */
  protected readonly given: PartInputs<Controls> = injectPartInputs('controls', this);
  private readonly commands = inject(FlowCommands);
  private readonly announcer = inject(FlowAnnouncer);
  private readonly viewport = inject(ViewportState).viewport;

  /** Whether dragging, connecting and selecting are on. */
  protected readonly interactive = inject(FlowOptions).interactive;
  /** The texts of the flow. */
  protected readonly messages: Signal<FlowMessages> = this.announcer.messages;
  // Each is a boolean, so the view does not run again while the viewport moves between the limits.
  /** Whether the flow is below its largest zoom. */
  protected readonly canZoomIn = this.commands.canExecute('viewport.zoomIn');
  /** Whether the flow is above its smallest zoom. */
  protected readonly canZoomOut = this.commands.canExecute('viewport.zoomOut');
  /** Whether there is something to fit. */
  protected readonly canFitView = this.commands.canExecute('viewport.fitView');
  /** Whether the flow can be locked and unlocked. */
  protected readonly canSetInteractive = this.commands.canExecute('flow.setInteractive');

  /** The class of each side the element touches. */
  protected readonly sides = computed(() => this.given.position().split('-').join(' '));

  /** The icon of the lock button: closed when dragging, connecting and selecting are all off. */
  protected readonly lock = computed((): string =>
    this.interactive()
      ? 'M21.333 10.667H19.81V7.619C19.81 3.429 16.38 0 12.19 0c-4.114 1.828-1.37 2.133.305 2.438 1.676.305 4.42 2.59 4.42 5.181v3.048H3.047A3.056 3.056 0 000 13.714v15.238A3.056 3.056 0 003.048 32h18.285a3.056 3.056 0 003.048-3.048V13.714a3.056 3.056 0 00-3.048-3.047zM12.19 24.533a3.056 3.056 0 01-3.047-3.047 3.056 3.056 0 013.047-3.048 3.056 3.056 0 013.048 3.048 3.056 3.056 0 01-3.048 3.047z'
      : 'M21.333 10.667H19.81V7.619C19.81 3.429 16.38 0 12.19 0 8 0 4.571 3.429 4.571 7.619v3.048H3.048A3.056 3.056 0 000 13.714v15.238A3.056 3.056 0 003.048 32h18.285a3.056 3.056 0 003.048-3.048V13.714a3.056 3.056 0 00-3.048-3.047zM12.19 24.533a3.056 3.056 0 01-3.047-3.047 3.056 3.056 0 013.047-3.048 3.056 3.056 0 013.048 3.048 3.056 3.056 0 01-3.048 3.047zm4.724-13.866H7.467V7.619c0-2.59 2.133-4.724 4.723-4.724 2.591 0 4.724 2.133 4.724 4.724v3.048z',
  );

  constructor() {
    // A press or a wheel over the controls must not move the canvas. `<wl-panel>` does this for itself only.
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(inject(ElementRegistry).register(element, { kind: 'panel' }));
  }

  /** Zooms in by one step. */
  protected pressZoomIn(): void {
    this.announceZoom(this.commands.execute('viewport.zoomIn'));
    this.zoomIn.emit();
  }

  /** Zooms out by one step. */
  protected pressZoomOut(): void {
    this.announceZoom(this.commands.execute('viewport.zoomOut'));
    this.zoomOut.emit();
  }

  /** Fits the view. */
  protected pressFitView(): void {
    // The command hands every option on to `fitView()`; its type names only those an agent can send.
    const options = this.fitViewOptions() as FlowCommandInput<'viewport.fitView'>;
    this.announceZoom(this.commands.execute('viewport.fitView', options));
    this.fitView.emit();
  }

  /** Says how large the flow is once it is there. */
  private announceZoom(moved: unknown): void {
    void Promise.resolve(moved).then(() => {
      this.announcer.announce(this.messages()['controls.zoom.ariaLiveMessage'](this.viewport()));
    });
  }

  /** Locks the flow, or unlocks it. */
  protected toggleInteractive(): void {
    const interactive = !this.interactive();
    void this.commands.execute('flow.setInteractive', { interactive });
    this.interactiveChange.emit(interactive);
  }
}
