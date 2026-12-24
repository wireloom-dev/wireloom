import { computed, signal, type Signal } from '@angular/core';
import { InteractionState } from '../contracts';
import type { BuiltInGesture } from '../types';
import { shallowEqual } from '../utils/shallow-equal';

/** A gesture that runs. */
export interface ActiveGesture {
  readonly name: string;
  /** Whether fingers make it. */
  readonly touch: boolean;
}

/** What the arbiter says about the gestures that run. */
export class DefaultInteractionState extends InteractionState {
  private readonly gestures = signal<readonly ActiveGesture[]>([]);
  private readonly pressed = signal(false);

  override readonly active = computed<readonly string[]>(() => this.gestures().map(({ name }) => name), {
    equal: shallowEqual,
  });
  override readonly pointerDown = this.pressed.asReadonly();
  override readonly dragging = this.runs('node-drag', 'selection-drag');
  override readonly connecting = this.runs('connect', 'reconnect');
  override readonly selecting = this.runs('marquee');
  override readonly panning = computed(() => this.gestures().some(({ name, touch }) => name === 'pane-pan' && !touch));

  /** Takes over what runs now. For the arbiter only. */
  update(gestures: readonly ActiveGesture[], pressed: boolean): void {
    this.gestures.set(gestures);
    this.pressed.set(pressed);
  }

  private runs(...names: readonly BuiltInGesture[]): Signal<boolean> {
    return computed(() => this.gestures().some(({ name }) => (names as readonly string[]).includes(name)));
  }
}
