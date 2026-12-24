import type { EdgeDirectiveInputs, NodeDirectiveInputs } from '../types';

/**
 * Makes nodes and edges from the directives in a template, for the declarative mode.
 *
 * - **Invariant.** An entity exists as long as its directive. Changes go back through the models of
 *   the directive, so the signals of the application are written directly.
 *   A node takes `position`, `selected`, `width` and `height`, an edge `selected`; every other change
 *   reaches the application through the changeset only. What only the flow writes, `dragging`, `resizing`
 *   and `measured`, is kept here and is no input.
 * - **Updates.** The entity is there before the first render is done: all that come in one pass come together.
 * - **Server.** The same as in the browser.
 */
export abstract class DirectiveSources {
  /**
   * Defines a node. `wlNode` calls it in its constructor, in its own injection context.
   *
   * @param node - the inputs and models of the directive
   */
  abstract defineNode(node: NodeDirectiveInputs): void;

  /**
   * Defines an edge. `wlEdge` calls it in its constructor, in its own injection context.
   *
   * @param edge - the inputs and models of the directive
   */
  abstract defineEdge(edge: EdgeDirectiveInputs): void;
}
