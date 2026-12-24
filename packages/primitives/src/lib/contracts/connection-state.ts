import type { Signal } from '@angular/core';
import type { ConnectionState as ConnectionValue, HandleRef } from '@wireloom/kernel';

/**
 * The connection the user is making, by dragging or with two clicks.
 *
 * - **Invariant.** At most one connection at a time. Positions are in flow coordinates.
 * - **Updates.** Synchronous, in the handler of the pointer event. Positions change with every move:
 *   derive what you need with a `computed`, so a view that needs one flag is not run each time.
 * - **Server.** No connection.
 */
export abstract class ConnectionState {
  /** The connection in upstream's shape. `inProgress` is false when there is none. */
  abstract readonly connection: Signal<ConnectionValue>;
  /**
   * The same connection for whoever does not follow the pointer, such as the handles, of which there may be
   * tens of thousands. It changes only when the connection starts or ends, finds or leaves a handle, or
   * becomes valid or invalid; the positions in it are the ones of that moment.
   */
  abstract readonly ends: Signal<ConnectionValue>;
  /** The handle that was clicked first, while a connection is made with two clicks. */
  abstract readonly clickStart: Signal<HandleRef | null>;

  /**
   * Shows a connection. For the connect and reconnect gestures.
   *
   * @param connection - the connection
   */
  abstract set(connection: ConnectionValue): void;
  /**
   * Remembers the first click. For the click-connect gesture.
   *
   * @param handle - the handle, `null` to forget it
   */
  abstract setClickStart(handle: HandleRef | null): void;
  /** Gives up the connection, as the command `connection.cancel`. The gesture behind it is cancelled. */
  abstract cancel(): void;
  /**
   * Names what `cancel` has to stop. For the connect and reconnect gestures.
   *
   * @param cancel - ends the gesture, `null` when it has ended
   */
  abstract setCancel(cancel: (() => void) | null): void;
}
