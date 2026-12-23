import { describe, expect, it } from 'vitest';

import type { PointerSample, XYPosition } from '../../model/index.js';
import type { EventEffect, SessionContext, SessionEffect, SessionProtocol, SessionState } from './index.js';

// The smallest session that uses the whole protocol: move one point once it passes a threshold.
type State = SessionState & Readonly<{ from: XYPosition; at: XYPosition }>;
type Options = Readonly<{ threshold: number }>;
type Moved = EventEffect<'move', XYPosition>;
type Session = SessionProtocol<PointerSample, State, null, Options, SessionEffect<Moved>, PointerSample>;

const rest = (state: State): ReturnType<Session['move']> => ({ state, effects: [] });

const session: Session = {
  start: (sample) => rest({ status: 'pending', from: sample.client, at: sample.client }),
  move: (state, sample, { options }) => {
    const at = sample.client;
    if (state.status === 'pending' && Math.hypot(at.x - state.from.x, at.y - state.from.y) < options.threshold) {
      return rest(state);
    }
    return {
      state: { ...state, status: 'active', at },
      effects: [{ type: 'event', name: 'move', detail: at, sample }],
    };
  },
  end: (state) => rest({ ...state, status: 'ended' }),
  cancel: (state) => rest({ ...state, status: 'cancelled', at: state.from }),
  tick: (state, tick) =>
    rest({ ...state, at: { x: state.at.x + tick.viewportDelta.x, y: state.at.y + tick.viewportDelta.y } }),
};

const sample = (x: number): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  client: { x, y: 0 },
  container: { x, y: 0 },
  flow: { x, y: 0 },
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target: {},
});

const context: SessionContext<null, Options> = {
  geometry: null,
  options: { threshold: 5 },
  viewport: { x: 0, y: 0, zoom: 1 },
};

describe('session protocol', () => {
  it('drives a session by values, with plain data as state and effects', () => {
    const started = session.start(sample(0), context);
    if (!started) throw new Error('declined');
    const below = session.move(started.state, sample(2), context);
    const moved = session.move(below.state, sample(10), context);
    const ticked = session.tick(moved.state, { time: 16, viewportDelta: { x: 3, y: 0 } }, context);

    expect(below.state.status).toBe('pending');
    expect(moved.effects).toHaveLength(1);
    expect(ticked.state.at).toEqual({ x: 13, y: 0 });
    expect(session.end(ticked.state, sample(13), context).state.status).toBe('ended');
    expect(session.cancel(ticked.state, context).state.at).toEqual({ x: 0, y: 0 });
    // No callback hides in the state or in the effects.
    expect(structuredClone(moved)).toEqual(moved);
  });
});
