import { computed, type Signal } from '@angular/core';
import type { ConnectionProgress } from '@wireloom/kernel';
import type { ConnectionState, FlowOptions } from '../contracts';

const known = new WeakMap<ConnectionState, Signal<ConnectionProgress>>();

type End = { readonly nodeId: string; readonly type: string; readonly id?: string | null } | null;

const sameEnd = (a: End, b: End): boolean =>
  a === b || (a?.nodeId === b?.nodeId && a?.type === b?.type && (a?.id ?? null) === (b?.id ?? null));

/** Whether no handle looks different. Where the pointer is does not matter. */
const sameForHandles = (a: ConnectionProgress, b: ConnectionProgress): boolean =>
  a.connectionMode === b.connectionMode &&
  a.connection.inProgress === b.connection.inProgress &&
  a.connection.isValid === b.connection.isValid &&
  a.clickStart?.nodeId === b.clickStart?.nodeId &&
  a.clickStart?.type === b.clickStart?.type &&
  a.clickStart?.handleId === b.clickStart?.handleId &&
  sameEnd(a.connection.fromHandle, b.connection.fromHandle) &&
  sameEnd(a.connection.toHandle, b.connection.toHandle);

/**
 * What handles have to know about the connection the user is making: one signal for all handles of a flow,
 * which does not change with every move of the pointer. Its positions are those of the last change.
 */
export function connectionProgressOf(state: ConnectionState, options: FlowOptions): Signal<ConnectionProgress> {
  let progress = known.get(state);
  if (!progress) {
    const connectionMode = options.get('connectionMode');
    progress = computed(
      () => ({ connection: state.connection(), clickStart: state.clickStart(), connectionMode: connectionMode() }),
      { equal: sameForHandles },
    );
    known.set(state, progress);
  }
  return progress;
}
