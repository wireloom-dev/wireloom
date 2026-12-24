import { signal } from '@angular/core';
import { InteractionState } from '../contracts';

/** Stub of WP-104: nobody does anything. */
export class DefaultInteractionState extends InteractionState {
  override readonly active = signal<readonly string[]>([]).asReadonly();
  override readonly pointerDown = signal(false).asReadonly();
  override readonly dragging = signal(false).asReadonly();
  override readonly connecting = signal(false).asReadonly();
  override readonly selecting = signal(false).asReadonly();
  override readonly panning = signal(false).asReadonly();
}
