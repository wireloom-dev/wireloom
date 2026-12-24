import { untracked } from '@angular/core';
import { FlowEvents } from '../../contracts';
import type { FlowEventHandler, FlowEventMap, FlowEventName, Unregister } from '../../types';

/** Stub of WP-100: the channels, without the report of a handler that throws. */
export class DefaultFlowEvents extends FlowEvents {
  private readonly channels = new Map<FlowEventName, Set<FlowEventHandler<never>>>();

  override emit<Name extends FlowEventName>(name: Name, payload: FlowEventMap[Name]): void {
    const handlers = this.channels.get(name) as Set<FlowEventHandler<FlowEventMap[Name]>> | undefined;
    if (!handlers) return;
    untracked(() => {
      for (const handler of [...handlers]) handler(payload);
    });
  }

  override on<Name extends FlowEventName>(name: Name, handler: FlowEventHandler<FlowEventMap[Name]>): Unregister {
    const handlers = this.channels.get(name) ?? new Set();
    this.channels.set(name, handlers);
    // An own function per registration, so the same handler can be added twice.
    const own: FlowEventHandler<FlowEventMap[Name]> = (payload) => {
      handler(payload);
    };
    handlers.add(own);
    return () => handlers.delete(own);
  }

  override handlers(name: FlowEventName): number {
    return this.channels.get(name)?.size ?? 0;
  }
}
