import { connectAction, contextOf, moveAction } from './flow-actions';

describe('the actions', () => {
  it('carry plain values', () => {
    expect(connectAction({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null })).toEqual({
      name: 'connect',
      context: { source: 'a', target: 'b' },
    });
    expect(connectAction({ source: 'a', target: 'b', sourceHandle: 'yes', targetHandle: 'in' }).context).toEqual({
      source: 'a',
      target: 'b',
      sourceHandle: 'yes',
      targetHandle: 'in',
    });
    expect(moveAction(new Map([['a', { x: 1, y: 2 }]])).context).toEqual({ nodes: [{ id: 'a', x: 1, y: 2 }] });
  });

  it('leave the words of the agent as they are', () => {
    const click = { name: 'nodeClick', context: { nodeId: 'a' } } as const;
    expect(contextOf({ order: 7 }, click)).toEqual({ nodeId: 'a', order: 7 });
    expect(contextOf({ nodeId: 'mine' }, click)).toEqual({ nodeId: 'mine' });
    for (const nothing of [undefined, null, 'text', ['x']]) expect(contextOf(nothing, click)).toEqual({ nodeId: 'a' });
  });
});
