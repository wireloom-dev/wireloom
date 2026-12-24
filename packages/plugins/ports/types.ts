import type { Signal } from '@angular/core';
import type { Connection, Edge, HandleRef, Node } from '@wireloom/kernel';

/** A type of ports, and what else fits into it. */
export interface PortType {
  /**
   * The types of source ports that a target port of this type takes besides its own, `'*'` for every one. It counts
   * in this direction only.
   */
  readonly accepts?: readonly string[] | '*';
  /**
   * What people call the type.
   *
   * @default its name
   */
  readonly label?: string;
}

/** The types of a flow, by name. */
export type PortTypes = Readonly<Record<string, PortType>>;

/** What a handle is as a port. */
export interface Port {
  /** The name of its type. One that is not among the types of the flow fits only itself. */
  readonly type: string;
  /**
   * How many edges it takes.
   *
   * @default any number
   */
  readonly max?: number | undefined;
}

/**
 * Says what a handle is as a port, from the data of its node. It also knows the ports of nodes that are not rendered.
 *
 * @param handle - the handle
 * @param node - its node
 * @returns the port, or `undefined` for a handle without rules
 */
export type PortResolver = (handle: HandleRef, node: Node) => Port | undefined;

/** Why a connection is refused. */
export interface PortRefusal {
  /** `type`: the target does not take the type of the source. `full`: `handle` has as many edges as it takes. */
  readonly reason: 'type' | 'full';
  /** What was to be connected. */
  readonly connection: Connection;
  /** The handle that refuses. */
  readonly handle: HandleRef;
  /** How many edges `handle` takes, for the reason `full`. */
  readonly max?: number;
  /** The port at the source, unless it has no rules. */
  readonly source: Port | undefined;
  /** The port at the target, unless it has no rules. */
  readonly target: Port | undefined;
  /** The reason in words, as a screen reader says it. */
  readonly message: string;
}

/**
 * Puts a refusal into words, for example in another language.
 *
 * @param refusal - what was refused, and why
 * @param types - the types of the flow, for their labels
 * @returns the text, empty to say nothing
 */
export type PortMessage = (refusal: Omit<PortRefusal, 'message'>, types: PortTypes) => string;

/** The ports of one flow. */
export interface FlowPorts {
  /**
   * Why the connection the user is making, or has just tried to make, is refused. `null` while nothing is wrong, and
   * again when the next connection starts.
   */
  readonly refusal: Signal<PortRefusal | null>;
  /**
   * Why the ports would refuse a connection. It changes nothing.
   *
   * @param connection - a connection, or an edge, which does not count against its own maximum
   * @returns the reason, `null` when they agree
   */
  explain(connection: Connection | Edge): PortRefusal | null;
}
