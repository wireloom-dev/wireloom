import { signal } from '@angular/core';
import { initialConnection, type ConnectionState as ConnectionValue, type HandleRef } from '@wireloom/kernel';
import { ConnectionState } from '../contracts';

/** What the connect gestures have written. The rules are in the session of the kernel. */
export class DefaultConnectionState extends ConnectionState {
  private readonly current = signal<ConnectionValue>(initialConnection);
  private readonly clicked = signal<HandleRef | null>(null);
  /** A connection can be dragged while another one waits for its second click. It ends first. */
  private running: readonly (() => void)[] = [];

  override readonly connection = this.current.asReadonly();
  override readonly clickStart = this.clicked.asReadonly();

  override set(connection: ConnectionValue): void {
    this.current.set(connection);
  }
  override setClickStart(handle: HandleRef | null): void {
    this.clicked.set(handle);
  }
  override cancel(): void {
    const stops = [...this.running].reverse();
    this.running = [];
    for (const stop of stops) stop();
  }
  override setCancel(cancel: (() => void) | null): void {
    this.running = cancel ? [...this.running, cancel] : this.running.slice(0, -1);
  }
}
