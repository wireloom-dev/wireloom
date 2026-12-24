import { inject, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom, withGuards } from '../../config';
import { EdgesState, FlowEvents, FlowOptions, FlowTransactions, NodesState } from '../../contracts';
import { FakeEdgesState, FakeNodesState, createFlowInjector, gridNodes } from '../../testing-internal';
import { FLOW_ID } from '../../tokens';
import type { FlowOptionSource } from '../../types';

function setup(options: FlowOptionSource = {}, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers });
  const injector = createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
    { provide: FLOW_ID, useValue: signal('of the flow') },
  );
  injector.get(FlowOptions).connect(options);
  return { injector, transactions: injector.get(FlowTransactions) };
}

const connection = { source: 'n0', target: 'n2', sourceHandle: null, targetHandle: null };
const edge = { id: 'e0', source: 'n0', target: 'n1' };
const elements = { nodes: [], edges: [] };

describe('guards', () => {
  it('come from every level, the inputs and code, and all have to agree', () => {
    const asked: string[] = [];
    let refusing = '';
    const guard = (name: string) => () => {
      asked.push(name);
      return name !== refusing;
    };
    const { transactions } = setup({ isValidConnection: () => guard('input') }, [
      provideWireloom(withGuards({ canConnect: guard('first') }), withGuards({ beforeConnect: () => true })),
      provideWireloom(withGuards({ canConnect: guard('second') })),
    ]);
    const end = transactions.guard({ canConnect: guard('code') });
    expect(transactions.canConnect(connection)).toBe(true);
    expect(asked.splice(0)).toEqual(['first', 'second', 'input', 'code']);
    refusing = 'second';
    expect(transactions.canConnect(edge)).toBe(false);
    expect(asked.splice(0)).toEqual(['first', 'second']);
    refusing = 'code';
    end();
    expect(transactions.canConnect(edge)).toBe(true);
  });

  it('are asked in the injection context of the flow, as inputs and as providers', () => {
    const contexts: string[] = [];
    const accept = () => {
      contexts.push(inject(FLOW_ID)());
      return true;
    };
    const all = { beforeConnect: accept, beforeReconnect: accept, beforeDelete: accept };
    const { transactions } = setup(
      {
        isValidConnection: () => accept,
        beforeConnect: () => accept,
        beforeReconnect: () => accept,
        beforeDelete: () => accept,
      },
      [provideWireloom(withGuards({ canConnect: accept, ...all }))],
    );
    expect(transactions.canConnect(connection)).toBe(true);
    expect(transactions.beforeConnect(connection)).toBe(connection);
    expect(transactions.beforeReconnect(edge, edge)).toBe(edge);
    expect(transactions.beforeDelete(elements)).toBe(elements);
    expect(contexts).toEqual(Array(8).fill('of the flow'));
  });

  it('accept when there is none', () => {
    const { transactions } = setup();
    expect(transactions.canConnect(connection)).toBe(true);
    expect(transactions.beforeConnect(connection)).toBe(connection);
  });

  it('rewrite what the next one is asked about', () => {
    const asked: unknown[] = [];
    const { transactions } = setup({}, [
      provideWireloom(
        withGuards({ beforeConnect: () => edge, beforeReconnect: (next) => ({ ...next, label: 'new' }) }),
        withGuards({
          beforeConnect: (value) => {
            asked.push(value);
            return true;
          },
          beforeReconnect: (next, old) => {
            asked.push([next, old]);
            return true;
          },
        }),
      ),
    ]);
    expect(transactions.beforeConnect(connection)).toBe(edge);
    expect(transactions.beforeReconnect(edge, edge)).toEqual({ ...edge, label: 'new' });
    expect(asked).toEqual([{ ...edge, sourceHandle: null, targetHandle: null }, [{ ...edge, label: 'new' }, edge]]);
  });

  it('may answer later, and stop at the first refusal without a trace', async () => {
    let answer: (accepted: boolean) => void = () => undefined;
    let last = 0;
    const { transactions, injector } = setup({}, [
      provideWireloom(
        withGuards({ beforeDelete: () => new Promise<boolean>((resolve) => (answer = resolve)) }),
        withGuards({
          beforeDelete: () => {
            last += 1;
            return true;
          },
        }),
      ),
    ]);
    const nodes = injector.get(NodesState);
    nodes.setNodes(gridNodes(2));
    const before = nodes.list();
    const heard: string[] = [];
    injector.get(FlowEvents).on('nodeChanges', () => heard.push('nodeChanges'));
    /** What a feature does with a guard. */
    const removeAll = async (): Promise<void> => {
      const accepted = await transactions.beforeDelete({ nodes: [...nodes.list()], edges: [] });
      if (!accepted) return;
      transactions.commit({ nodeChanges: accepted.nodes.map(({ id }) => ({ id, type: 'remove' })) });
    };
    const refused = removeAll();
    expect(nodes.list()).toBe(before);
    answer(false);
    await refused;
    expect(nodes.list()).toBe(before);
    expect([last, heard]).toEqual([0, []]);
    const accepted = removeAll();
    expect(nodes.list()).toBe(before);
    answer(true);
    await accepted;
    expect(nodes.list()).toEqual([]);
    expect([last, heard]).toEqual([1, ['nodeChanges']]);
  });

  it('refuse when the flow has ended meanwhile', async () => {
    let answer: (accepted: boolean) => void = () => undefined;
    const { transactions } = setup({
      beforeDelete: () => () => new Promise<boolean>((resolve) => (answer = resolve)),
    });
    const pending = transactions.beforeDelete(elements);
    TestBed.resetTestingModule();
    answer(true);
    expect(await pending).toBeNull();
  });
});
