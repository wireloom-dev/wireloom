import {
  Component,
  ElementRef,
  ErrorHandler,
  InjectionToken,
  Injector,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  reflectComponentType,
  untracked,
  type ComponentRef,
  type Signal,
  type Type,
} from '@angular/core';
import { Handle, NODE_CONTEXT, injectFlow, type NodeProps, type NodeTypes } from '@wireloom/core';
import type { HostHandleOptions, HostNode, HostNodeProps, HostNodeTemplate, HostNodeTypes } from './types';

/** Makes a component, at an element that is there or at a new one, and has the application render it. */
export type Place = (
  component: Type<unknown>,
  injector: Injector,
  inputs: object,
  element?: Element,
) => ComponentRef<unknown>;

/** What the nodes of an element get from it. */
export interface HostNodes {
  /** The node types the host has set. */
  readonly types: Signal<HostNodeTypes>;
  /** Makes the component of a handle. */
  readonly place: Place;
}

/** The element a node belongs to. */
export const HOST_NODES: InjectionToken<HostNodes> = new InjectionToken<HostNodes>('wireloom host nodes');

/** What a template is told. The compiler rejects this list when a property is missing. */
const propNames = Object.keys({
  id: true,
  type: true,
  data: true,
  selected: true,
  dragging: true,
  draggable: true,
  selectable: true,
  isConnectable: true,
  deletable: true,
  width: true,
  height: true,
  zIndex: true,
  parentId: true,
  sourcePosition: true,
  targetPosition: true,
  dragHandle: true,
} satisfies Record<keyof HostNodeProps, true>) as (keyof HostNodeProps)[];

/**
 * A node that a function of the host draws. All node types of the host are this component, so a map of node types
 * with the same functions draws nothing again.
 */
@Component({
  selector: 'wl-host-node',
  template: '',
  encapsulation: ViewEncapsulation.None,
  // Not a static style: Angular writes that as an attribute, which a Content-Security-Policy can forbid.
  host: { '[style.display]': "'block'" },
})
export class HostNodeView {
  private readonly context = inject(NODE_CONTEXT);
  private readonly host = inject(HOST_NODES);
  private readonly injector = inject(Injector);
  private readonly errors = inject(ErrorHandler);
  private readonly instance = injectFlow();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly listeners = new Set<() => void>();

  private readonly props = computed(() => {
    const signals: Readonly<Record<keyof NodeProps, Signal<unknown>>> = this.context;
    return Object.fromEntries(propNames.map((name) => [name, signals[name]()])) as unknown as HostNodeProps;
  });

  constructor() {
    const template = computed(() => this.host.types()[this.context.type() ?? ''] as HostNodeTemplate | undefined);
    effect((onCleanup) => {
      const draw = template();
      if (draw) onCleanup(untracked(() => this.draw(draw)));
    });
    effect(() => {
      this.props();
      untracked(() => {
        for (const tell of this.listeners) tell();
      });
    });
  }

  /** Lets the host draw, and returns what ends all of it. */
  private draw(template: HostNodeTemplate): () => void {
    const { element, instance, listeners } = this;
    const handles = new Set<() => void>();
    const current = () => untracked(this.props);
    const node: HostNode = {
      get props() {
        return current();
      },
      instance,
      watch: (listener) => {
        let told: HostNodeProps | undefined;
        const tell = () => {
          const props = current();
          if (props === told) return;
          told = props;
          this.run(() => listener(props));
        };
        listeners.add(tell);
        tell();
        return () => {
          listeners.delete(tell);
        };
      },
      handle: (at, options = {}) => {
        const end = this.addHandle(at, options);
        handles.add(end);
        return () => {
          if (handles.delete(end)) end();
        };
      },
    };
    const cleanup = this.run(() => template(element, node));
    return () => {
      listeners.clear();
      for (const end of handles) end();
      // An arrow function returns whatever it called last.
      if (typeof cleanup === 'function') this.run(cleanup as () => unknown);
      // The content is the host's and no template of ours, so no hydration looks for it.
      element.replaceChildren();
    };
  }

  private addHandle(element: Element, options: HostHandleOptions): () => void {
    const ref = untracked(() => this.host.place(Handle, this.injector, options, element));
    return () => {
      ref.destroy();
    };
  }

  /** An error of the host ends neither the render nor the other nodes. */
  private run(task: () => unknown): unknown {
    try {
      return task();
    } catch (error) {
      this.errors.handleError(error);
      return undefined;
    }
  }
}

/** The component of each node type: the one of the host, or ours for a function. */
export function componentsOf(types: HostNodeTypes): NodeTypes {
  return Object.fromEntries(
    Object.entries(types).map(([type, look]) => [
      type,
      reflectComponentType(look as Type<unknown>) ? (look as Type<unknown>) : HostNodeView,
    ]),
  );
}
