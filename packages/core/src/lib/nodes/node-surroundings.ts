import { DestroyRef, Injectable, computed, inject, type Signal } from '@angular/core';
import {
  FLOW_ID,
  FlowAnnouncer,
  FlowDiagnostics,
  FlowOptions,
  FlowWriter,
  NodesState,
  shallowEqual,
  type FlowMessages,
} from '@wireloom/primitives';
import { NodeTypeRegistry } from '../types/type-registry';
import { lookOf, type NodeLook } from './node-look';

/**
 * What all nodes of a flow have in common, found once. A node that injects each of these itself searches all
 * elements up to the flow for each, and one that reads each option itself follows each.
 */
@Injectable()
export class NodeSurroundings {
  readonly nodes = inject(NodesState);
  readonly diagnostics = inject(FlowDiagnostics);
  private readonly types = inject(NodeTypeRegistry);
  private readonly looks = new Map<string, Signal<NodeLook>>();

  /** The options and texts a node reads for its element. */
  readonly settings: Signal<{
    readonly draggable: boolean;
    readonly focusable: boolean;
    readonly noPanClass: string;
    readonly describedBy: string | null;
    readonly messages: FlowMessages;
  }>;

  constructor() {
    const options = inject(FlowOptions);
    const flowId = inject(FLOW_ID);
    const { messages } = inject(FlowAnnouncer);
    this.settings = computed(() => ({
      draggable: options.get('nodesDraggable')(),
      focusable: options.get('nodesFocusable')(),
      noPanClass: options.get('noPanClass')(),
      describedBy: options.get('disableKeyboardA11y')() ? null : `angular-flow__node-desc-${flowId()}`,
      messages: messages(),
    }));
    const common = computed(() => [this.settings(), this.types.epoch()]);
    inject(DestroyRef).onDestroy(inject(FlowWriter).follow('node', common));
  }

  /**
   * What draws a type. Reads a signal, the same one for all nodes of the type.
   *
   * @param type - the type of a node
   */
  look(type: string): NodeLook {
    let look = this.looks.get(type);
    if (!look) this.looks.set(type, (look = computed(() => lookOf(type, this.types), { equal: shallowEqual })));
    return look();
  }
}
