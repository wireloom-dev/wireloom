import { signal } from '@angular/core';
import { initialConnection, type ConnectionState as ConnectionValue, type HandleRef } from '@wireloom/kernel';
import { ConnectionState } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-130: no connection is made. */
export class DefaultConnectionState extends ConnectionState {
  override readonly connection = signal<ConnectionValue>(initialConnection).asReadonly();
  override readonly clickStart = signal<HandleRef | null>(null).asReadonly();

  override set(): void {
    notImplemented('WP-130');
  }
  override setClickStart(): void {
    notImplemented('WP-130');
  }
  override cancel(): void {
    notImplemented('WP-130');
  }
  override setCancel(): void {
    notImplemented('WP-130');
  }
}
