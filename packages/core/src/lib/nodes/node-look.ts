import type { TemplateRef, Type } from '@angular/core';
import type { NodeTypeRegistry } from '../types/type-registry';

/** The node types of the kit. */
export const builtIn: readonly string[] = ['default', 'input', 'output', 'group'];

/** What draws a node. */
export interface NodeLook {
  /** The type that is drawn, which is `default` for a type nobody has registered. */
  readonly type: string;
  /** What the application has registered for it. The kit draws the type when there is nothing. */
  readonly custom: TemplateRef<unknown> | Type<unknown> | undefined;
  /** The type of the node when nobody has registered it. */
  readonly unknown: string | undefined;
}

/**
 * Finds what draws a type: what the application has registered, then what the kit has, then `default`.
 *
 * @param type - the type of the node
 * @param registry - what the application has registered
 */
export function lookOf(type: string, registry: NodeTypeRegistry): NodeLook {
  const custom = registry.resolve(type);
  if (custom || builtIn.includes(type)) return { type, custom, unknown: undefined };
  // As upstream, an application that has replaced `default` gets its own look for an unknown type as well.
  return { type: 'default', custom: registry.resolve('default'), unknown: type };
}
