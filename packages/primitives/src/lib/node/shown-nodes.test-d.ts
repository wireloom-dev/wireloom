import { Directive, inject, model, signal, type OnChanges } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { DirectiveSources, InputPipeline, NodesState } from '../contracts';
import { noop } from '../utils/noop';

/*
 * What the specs of this directory share. It has no test in it: with this name it may use the test
 * helpers of the library, is type checked, and is neither run as a spec nor shipped or counted.
 */

/** Gives a headless flow the nodes of an array, as the kit does; `wlNode` then only shows them. */
@Directive({ selector: '[wlFlow][appNodes]', exportAs: 'appNodes' })
export class ShownNodes implements OnChanges {
  readonly appNodes = model.required<readonly Node[]>();
  readonly state = inject(NodesState);
  readonly pipeline = inject(InputPipeline);
  private readonly binding = this.state.connectArray({
    value: this.appNodes,
    initial: signal(undefined),
    write: (nodes) => {
      this.appNodes.set(nodes);
    },
  });

  constructor() {
    // Not `ENTITY_ORIGIN`: `wlFlow` provides it on the same element, and one of the two wins.
    inject(DirectiveSources).defineNode = noop;
  }

  ngOnChanges(): void {
    this.binding.sync();
  }
}

/** Changes one node of an array and keeps the others. */
export const change =
  (id: string, fields: Partial<Node>) =>
  (nodes: readonly Node[]): readonly Node[] =>
    nodes.map((node) => (node.id === id ? { ...node, ...fields } : node));
