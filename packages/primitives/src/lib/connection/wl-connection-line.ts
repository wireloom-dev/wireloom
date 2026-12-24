import { Directive, computed, inject, type Signal } from '@angular/core';
import { edgePaths, type ConnectionState as ConnectionValue } from '@wireloom/kernel';
import { ConnectionState, FlowOptions } from '../contracts';

/**
 * The line shown while the user makes a connection. The template draws it from `path()`.
 *
 * @example
 * ```html
 * <svg:g wlConnectionLine #line="wlConnectionLine">
 *   @if (line.inProgress()) { <svg:path [attr.d]="line.path()" /> }
 * </svg:g>
 * ```
 */
@Directive({
  selector: '[wlConnectionLine]:not(ng-template)',
  exportAs: 'wlConnectionLine',
  host: { class: 'wl-connection-line' },
})
export class WlConnectionLine {
  private readonly type = inject(FlowOptions).get('connectionLineType');

  /** The connection the user is making. */
  readonly connection: Signal<ConnectionValue> = inject(ConnectionState).connection;

  /** Whether there is one. */
  readonly inProgress: Signal<boolean> = computed(() => this.connection().inProgress);

  /** The path from the handle to the pointer, of the type `connectionLineType`. Empty when there is no connection. */
  readonly path: Signal<string> = computed(() => {
    const connection = this.connection();
    if (!connection.from) return '';
    const { from, fromPosition, to, toPosition } = connection;
    // A type that is not known draws a straight line, as upstream.
    const type = this.type();
    const [path] = edgePaths[Object.hasOwn(edgePaths, type) ? type : 'straight']({
      sourceX: from.x,
      sourceY: from.y,
      sourcePosition: fromPosition,
      targetX: to.x,
      targetY: to.y,
      targetPosition: toPosition,
    });
    return path;
  });
}
