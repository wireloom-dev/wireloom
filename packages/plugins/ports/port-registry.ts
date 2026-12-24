import { Injectable, inject, signal, type Signal, type WritableSignal } from '@angular/core';
import type { HandleRef } from '@wireloom/kernel';
import { injectFlowRuntime, type FlowCommands } from '@wireloom/primitives';
import type { FlowPorts, Port } from './types';

/** The rules of a flow, as its ports ask them. */
export interface PortRules extends FlowPorts {
  /** Whether a handle has as many edges as it takes. */
  isFull(handle: HandleRef): boolean;
  /** Whether the connection being made could end at a handle, `null` when none is made or it starts there. */
  fits(handle: HandleRef): boolean | null;
}

const keyOf = ({ nodeId, type, handleId }: HandleRef): string => JSON.stringify([nodeId, type, handleId]);

/** What `wlPort` says in the nodes of a flow, and the rules of `wlPorts`. The two may come in any order. */
export class PortRegistry {
  private readonly ports = new Map<string, Signal<Port>>();
  /** `undefined` while the flow has no `wlPorts`. */
  readonly rules: WritableSignal<PortRules | undefined> = signal(undefined);

  /** Adds a port. Returns what takes it away. */
  add(handle: HandleRef, port: Signal<Port>): () => void {
    const key = keyOf(handle);
    this.ports.set(key, port);
    return () => {
      // The same handle may be there again before the old one is destroyed.
      if (this.ports.get(key) === port) this.ports.delete(key);
    };
  }

  port(handle: HandleRef): Port | undefined {
    return this.ports.get(keyOf(handle))?.();
  }
}

/** The registry of each flow, so that it is found from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
class PortRegistries {
  private readonly byFlow = new WeakMap<FlowCommands, PortRegistry>();

  /** @param flow - the commands of the flow, which stand for it */
  of(flow: FlowCommands): PortRegistry {
    let registry = this.byFlow.get(flow);
    if (!registry) {
      registry = new PortRegistry();
      this.byFlow.set(flow, registry);
    }
    return registry;
  }
}

/** The registry of the flow the caller is inside. */
export const injectPortRegistry = (): PortRegistry => inject(PortRegistries).of(injectFlowRuntime().commands);
