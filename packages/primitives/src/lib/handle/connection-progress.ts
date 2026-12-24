import { computed, type Injector, type Signal } from '@angular/core';
import type { ConnectionProgress } from '@wireloom/kernel';
import { ConnectionState, FlowOptions, FlowWriter } from '../contracts';

const known = new WeakMap<ConnectionState, Signal<ConnectionProgress>>();

/**
 * What handles have to know about the connection the user is making: one signal for all handles of a flow.
 * Nothing it reads changes while only the pointer moves, so then no handle is asked. With another value of it all
 * handles are written.
 *
 * @param flow - the services of the flow
 */
export function connectionProgressOf(flow: Injector): Signal<ConnectionProgress> {
  const state = flow.get(ConnectionState);
  let progress = known.get(state);
  if (!progress) {
    const connectionMode = flow.get(FlowOptions).get('connectionMode');
    progress = computed(() => ({
      connection: state.ends(),
      clickStart: state.clickStart(),
      connectionMode: connectionMode(),
    }));
    known.set(state, progress);
    flow.get(FlowWriter).follow('handle', progress);
  }
  return progress;
}
