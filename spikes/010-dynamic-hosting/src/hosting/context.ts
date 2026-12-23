import { computed, inject, InjectionToken, type Signal } from '@angular/core';
import {
  EDGE_PROP_NAMES,
  NODE_PROP_NAMES,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from './model';

/** Every prop as a signal: what `injectNodeContext()` and `injectEdgeContext()` return. */
export type Signals<T> = { readonly [K in keyof T]-?: Signal<T[K]> };

export type NodeContext<N extends Node = Node> = Signals<NodeProps<N>>;
export type EdgeContext<E extends Edge = Edge> = Signals<EdgeProps<E>>;

/**
 * One per hosted node or edge. `signals` feeds components; `values` feeds templates: a stable
 * object whose getters read the signals, so a change refreshes only the views that read it.
 * Both are built lazily: a prop nobody reads costs nothing.
 */
export interface HostContext<T> {
  readonly signals: Signals<T>;
  readonly values: Readonly<T>;
}

function contextFactory<T extends object>(
  names: readonly (keyof T & string)[],
): (props: Signal<T>) => HostContext<T> {
  class LazySignals {
    readonly cache = new Map<string, Signal<unknown>>();
    constructor(readonly props: Signal<T>) {}
  }
  class Values {
    constructor(readonly signals: Record<string, Signal<unknown>>) {}
  }
  for (const name of names) {
    Object.defineProperty(LazySignals.prototype, name, {
      get(this: LazySignals): Signal<unknown> {
        let value = this.cache.get(name);
        if (!value) {
          value = computed(() => this.props()[name]);
          this.cache.set(name, value);
        }
        return value;
      },
    });
    Object.defineProperty(Values.prototype, name, {
      enumerable: true,
      get(this: Values): unknown {
        return this.signals[name]?.();
      },
    });
  }
  return (props) => {
    const signals = new LazySignals(props) as unknown as Signals<T>;
    const values = new Values(signals as unknown as Record<string, Signal<unknown>>);
    return { signals, values: values as unknown as Readonly<T> };
  };
}

export const createNodeContext = contextFactory<NodeProps>(NODE_PROP_NAMES);
export const createEdgeContext = contextFactory<EdgeProps>(EDGE_PROP_NAMES);

export const NODE_CONTEXT = new InjectionToken<NodeContext>('wl.node-context');
export const EDGE_CONTEXT = new InjectionToken<EdgeContext>('wl.edge-context');

export function injectNodeContext<N extends Node = Node>(): NodeContext<N> {
  return inject(NODE_CONTEXT) as unknown as NodeContext<N>;
}

export function injectEdgeContext<E extends Edge = Edge>(): EdgeContext<E> {
  return inject(EDGE_CONTEXT) as unknown as EdgeContext<E>;
}
