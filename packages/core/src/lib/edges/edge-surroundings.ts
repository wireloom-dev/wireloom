import { DestroyRef, Injectable, computed, inject, type Signal, type TemplateRef, type Type } from '@angular/core';
import { edgePaths, type EdgePathFn } from '@wireloom/kernel';
import {
  EDGE_PATHS,
  EdgesState,
  FLOW_ID,
  FlowAnnouncer,
  FlowDiagnostics,
  FlowOptions,
  FlowWriter,
  injectExtensions,
  shallowEqual,
  type EdgePathMap,
  type FlowMessages,
} from '@wireloom/primitives';
import { EdgeTypeRegistry } from '../types/type-registry';
import { ReconnectHover } from './reconnect-hover';

/** What draws an edge. */
export interface EdgeLook {
  /** The type in force: `default` when nobody knows the one of the edge. */
  readonly type: string;
  /** The template or the component. Without one the path function of the type is drawn. */
  readonly view: TemplateRef<unknown> | Type<unknown> | undefined;
  /** The path function of the type. */
  readonly path: EdgePathFn;
  /** The type of the edge, when nobody knows it. */
  readonly unknown?: string;
}

/**
 * What all edges of a flow have in common, found once. An edge that injects each of these itself searches all
 * elements up to the flow for each, and one that reads each option itself follows each.
 */
@Injectable()
export class EdgeSurroundings {
  readonly edges = inject(EdgesState);
  readonly diagnostics = inject(FlowDiagnostics);
  readonly hover = inject(ReconnectHover);
  readonly reconnectRadius: Signal<number>;
  private readonly types = inject(EdgeTypeRegistry);
  readonly writer = inject(FlowWriter);
  private readonly paths = Object.assign({}, edgePaths, ...injectExtensions(EDGE_PATHS)) as EdgePathMap;
  private readonly looks = new Map<string, Signal<EdgeLook>>();

  /** The options and texts an edge reads for its element. */
  readonly settings: Signal<{
    readonly selectable: boolean;
    readonly focusable: boolean;
    readonly reconnectable: boolean;
    readonly noPanClass: string;
    readonly flowId: string;
    readonly messages: FlowMessages;
  }>;

  constructor() {
    const options = inject(FlowOptions);
    const flowId = inject(FLOW_ID);
    const { messages } = inject(FlowAnnouncer);
    this.reconnectRadius = options.get('reconnectRadius');
    this.settings = computed(() => ({
      selectable: options.get('elementsSelectable')(),
      focusable: options.get('edgesFocusable')(),
      reconnectable: options.get('edgesReconnectable')(),
      noPanClass: options.get('noPanClass')(),
      flowId: flowId(),
      messages: messages(),
    }));
    const common = computed(() => [this.settings(), this.types.epoch()]);
    inject(DestroyRef).onDestroy(this.writer.follow('edge', common));
  }

  /**
   * The look of a type: a template, then a component, then a path function. Reads a signal, the same one for all
   * edges of the type.
   *
   * @param name - the type of the edge
   */
  look(name: string | undefined): EdgeLook {
    const type = name === undefined || name === '' ? 'default' : name;
    let look = this.looks.get(type);
    if (!look) this.looks.set(type, (look = computed(() => this.find(type), { equal: shallowEqual })));
    return look();
  }

  private find(type: string): EdgeLook {
    const { paths } = this;
    const view = this.types.resolve(type);
    const own = Object.hasOwn(paths, type) ? paths[type] : undefined;
    const path = own ?? paths['default'] ?? edgePaths.default;
    if (view || own) return { type, view, path };
    return { type: 'default', view: this.types.resolve('default'), path, unknown: type };
  }
}
