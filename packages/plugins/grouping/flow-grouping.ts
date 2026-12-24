import type { Signal } from '@angular/core';

/** What {@link FlowGrouping.create} makes a group of. */
export interface CreateGroupOptions {
  /** The ids of the nodes, the selected ones by default. One that is inside another one of them stays inside it. */
  readonly nodes?: readonly string[];
  /** The `data` of the group, for example its label. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** Which nodes to act on. */
export interface GroupTargets {
  /** Their ids, the selected ones by default. */
  readonly nodes?: readonly string[];
}

/** Which nodes to collapse, and what goes with them. */
export interface CollapseOptions extends GroupTargets {
  /**
   * What a node hides: its `children`, or everything that can be reached from it along the `edges`. By default the
   * children, and the edges for a node without children.
   */
  readonly by?: 'children' | 'edges';
}

/**
 * The groups of one flow. Each action is one transaction, so one undo takes it back, and does what the command of the
 * same name does. A node that is hidden is left alone.
 */
export interface FlowGrouping {
  /** Whether a node is selected that can become part of a group. */
  readonly canCreate: Signal<boolean>;
  /** Whether a group is selected. */
  readonly canDissolve: Signal<boolean>;
  /** Whether a node is selected that has something to hide. */
  readonly canCollapse: Signal<boolean>;
  /** Whether a collapsed node is selected. */
  readonly canExpand: Signal<boolean>;
  /**
   * Makes nodes the children of a new group around them.
   *
   * @returns the id of the group, `null` when there was nothing to group
   */
  create(options?: CreateGroupOptions): string | null;
  /**
   * Removes groups and keeps what is in them. The guard `beforeDelete` is asked about the groups and their own edges.
   *
   * @returns the ids of the groups that are gone
   */
  dissolve(options?: GroupTargets): Promise<string[]>;
  /**
   * Hides what is inside of nodes, and shows the edges from there to other nodes at the collapsed node.
   *
   * @returns the ids of the nodes that were collapsed
   */
  collapse(options?: CollapseOptions): string[];
  /**
   * Shows what was hidden, and puts every edge back.
   *
   * @returns the ids of the nodes that were expanded
   */
  expand(options?: GroupTargets): string[];
  /**
   * Collapses a node, or expands it when it is collapsed.
   *
   * @param id - the node
   */
  toggle(id: string): void;
  /**
   * Whether a node is collapsed. It reads a signal, so a template follows it.
   *
   * @param id - the node
   */
  isCollapsed(id: string): boolean;
}
