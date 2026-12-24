import { signal } from '@angular/core';
import { initialConnection, type ConnectionState as ConnectionValue, type HandleRef } from '@wireloom/kernel';
import { ConnectionState } from '../contracts';

type End = ConnectionValue['fromHandle'];

const isSameHandle = (a: End, b: End): boolean =>
  a === b || (a?.nodeId === b?.nodeId && a?.type === b?.type && (a?.id ?? null) === (b?.id ?? null));

/** Whether nothing but the pointer has moved. */
const haveSameEnds = (a: ConnectionValue, b: ConnectionValue): boolean =>
  a.inProgress === b.inProgress &&
  a.isValid === b.isValid &&
  isSameHandle(a.fromHandle, b.fromHandle) &&
  isSameHandle(a.toHandle, b.toHandle);

/** What the connect gestures have written. The rules are in the session of the kernel. */
export class DefaultConnectionState extends ConnectionState {
  private readonly current = signal<ConnectionValue>(initialConnection);
  // Written with every move and not derived: a `computed` that stays the same still has every reader ask it.
  private readonly attached = signal<ConnectionValue>(initialConnection, { equal: haveSameEnds });
  private readonly clicked = signal<HandleRef | null>(null);
  /** A connection can be dragged while another one waits for its second click. It ends first. */
  private running: readonly (() => void)[] = [];

  override readonly connection = this.current.asReadonly();
  override readonly ends = this.attached.asReadonly();
  override readonly clickStart = this.clicked.asReadonly();

  override set(connection: ConnectionValue): void {
    this.current.set(connection);
    this.attached.set(connection);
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
