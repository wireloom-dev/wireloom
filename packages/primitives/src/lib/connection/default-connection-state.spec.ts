import { computed } from '@angular/core';
import { initialConnection, type ConnectionInProgress } from '@wireloom/kernel';
import { DefaultConnectionState } from './default-connection-state';

const handle = (nodeId: string, type: 'source' | 'target') =>
  ({ id: null, nodeId, type, position: 'right', x: 0, y: 0, width: 1, height: 1 }) as const;

const dragged = (x: number, more: Partial<ConnectionInProgress> = {}) =>
  ({
    inProgress: true,
    isValid: null,
    from: { x: 0, y: 0 },
    fromHandle: handle('a', 'source'),
    fromPosition: 'right',
    to: { x, y: 0 },
    toHandle: null,
    toPosition: 'left',
    toNode: null,
    pointer: { x, y: 0 },
    ...more,
  }) as ConnectionInProgress;

describe('the ends of a connection', () => {
  it('ask nobody again while only the pointer moves', () => {
    const state = new DefaultConnectionState();
    let runs = 0;
    const reader = computed(() => {
      runs += 1;
      return state.ends().toHandle?.nodeId ?? state.ends().inProgress;
    });
    const seen = () => {
      runs = 0;
      return [reader(), runs];
    };
    expect(seen()).toEqual([false, 1]);
    state.set(dragged(1));
    expect(seen()).toEqual([true, 1]);
    state.set(dragged(2));
    state.set(dragged(3));
    expect(seen()).toEqual([true, 0]);
    expect(state.connection().to).toEqual({ x: 3, y: 0 });

    state.set(dragged(4, { toHandle: handle('b', 'target'), isValid: false }));
    expect(seen()).toEqual(['b', 1]);
    state.set(dragged(4, { toHandle: handle('b', 'target'), isValid: true }));
    expect(seen()).toEqual(['b', 1]);
    state.set(initialConnection);
    expect(seen()).toEqual([false, 1]);
  });
});
