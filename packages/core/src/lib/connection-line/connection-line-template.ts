import { DestroyRef, Directive, TemplateRef, inject } from '@angular/core';
import type { ConnectionInProgress, ConnectionLineType, Node, StyleDeclarations } from '@wireloom/kernel';
import { ConnectionLineRegistry } from '../types/connection-line-registry';

/**
 * What a connection line of an application gets, as inputs of a component or as the context of a
 * template. The names are upstream's.
 */
export interface ConnectionLineProps<NodeType extends Node = Node> {
  /** The connection the user is making. */
  readonly connection: ConnectionInProgress<NodeType>;
  /** The path of the type `connectionLineType`. */
  readonly path: string;
  /** The type of the path. */
  readonly connectionLineType: ConnectionLineType;
  /** The styles of `connectionLineStyle`. */
  readonly connectionLineStyle: StyleDeclarations | undefined;
  /** Whether the connection may be made: `valid`, `invalid`, or `null` away from a handle. */
  readonly connectionStatus: 'valid' | 'invalid' | null;
  /** The start. */
  readonly fromX: number;
  /** The start. */
  readonly fromY: number;
  /** The end: the pointer, or the handle it is over. */
  readonly toX: number;
  /** The end: the pointer, or the handle it is over. */
  readonly toY: number;
}

/** The context of `<ng-template wlConnectionLine let-connection>`. */
export interface ConnectionLineContext<NodeType extends Node = Node> extends ConnectionLineProps<NodeType> {
  /** The connection the user is making. */
  readonly $implicit: ConnectionInProgress<NodeType>;
}

/**
 * The connection line as a template, inside the flow. The outermost elements need the prefix `svg:`.
 *
 * @example
 * ```html
 * <ng-template wlConnectionLine let-connection let-path="path">
 *   <svg:path [attr.d]="path" [class.bad]="connection.isValid === false" />
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[wlConnectionLine]' })
export class ConnectionLineTemplate {
  constructor() {
    const template = inject<TemplateRef<unknown>>(TemplateRef);
    inject(DestroyRef).onDestroy(inject(ConnectionLineRegistry).add(template));
  }

  /**
   * Tells the template checker what `let-` variables are.
   *
   * @param directive - the directive
   * @param context - the context of the template
   */
  static ngTemplateContextGuard(directive: ConnectionLineTemplate, context: unknown): context is ConnectionLineContext {
    return context !== undefined;
  }
}
