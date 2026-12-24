import { computed, type Signal } from '@angular/core';
import type { ConnectionProgress } from '@wireloom/kernel';
import type { ConnectionState, FlowOptions } from '../contracts';

const known = new WeakMap<ConnectionState, Signal<ConnectionProgress>>();

/**
 * What handles have to know about the connection the user is making: one signal for all handles of a flow.
 * Nothing it reads changes while only the pointer moves, so then no handle is asked.
 */
export function connectionProgressOf(state: ConnectionState, options: FlowOptions): Signal<ConnectionProgress> {
  let progress = known.get(state);
  if (!progress) {
    const connectionMode = options.get('connectionMode');
    progress = computed(() => ({
      connection: state.ends(),
      clickStart: state.clickStart(),
      connectionMode: connectionMode(),
    }));
    known.set(state, progress);
  }
  return progress;
}
