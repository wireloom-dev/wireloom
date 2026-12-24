import { Directive, booleanAttribute, computed, input, type Signal } from '@angular/core';
import { defaults, type Edge, type HandleType, type IsValidConnection, type Position } from '@wireloom/kernel';

/** What a handle has to do with the connection the user is making. */
export interface HandleConnection {
  /** The connection starts here. */
  readonly connectingFrom: boolean;
  /** The connection would end here. */
  readonly connectingTo: boolean;
  /** The connection would end here and may be made. */
  readonly valid: boolean;
  /** This handle was clicked to start a connection. */
  readonly clickConnecting: boolean;
  /** The handle can be used now: to start a connection, or to end the one that is being made. */
  readonly connectionIndicator: boolean;
}

/**
 * Makes an element a handle: a place on a node where edges start or end.
 *
 * @example
 * ```html
 * <span wlHandle type="source" position="right"></span>
 * ```
 */
@Directive({
  selector: '[wlHandle]',
  exportAs: 'wlHandle',
  host: { class: 'wl-handle' },
})
export class WlHandle {
  /**
   * Whether edges start or end here.
   *
   * @default 'source'
   */
  readonly type = input<HandleType>(defaults.handleType);

  /**
   * The side of the node, for the direction edges leave in.
   *
   * @default 'top'
   */
  readonly position = input<Position>(defaults.handlePosition);

  /** The id, needed when a node has several handles of one type. */
  readonly id = input<string | null>(null);

  /**
   * Whether the handle can be connected.
   *
   * @default true
   */
  readonly connectable = input(true, { transform: booleanAttribute });

  /**
   * Whether a connection may start here.
   *
   * @default true
   */
  readonly connectableStart = input(true, { transform: booleanAttribute });

  /**
   * Whether a connection may end here.
   *
   * @default true
   */
  readonly connectableEnd = input(true, { transform: booleanAttribute });

  /** Whether a connection with this handle may be made. Asked before the check of the flow. */
  readonly isValidConnection = input<IsValidConnection<Edge>>();

  /** What the handle has to do with the connection the user is making. */
  readonly connection: Signal<HandleConnection> = computed(() => ({
    connectingFrom: false,
    connectingTo: false,
    valid: false,
    clickConnecting: false,
    connectionIndicator: false,
  }));
}
