import { TestBed } from '@angular/core/testing';
import { InNodes, SignalNode, open } from './forms-page.test-d';
import { joinFieldEdits } from './public-api';

afterEach(() => {
  document.body.replaceChildren();
});

/** The transactions of some edits, and which of them would be one step with the one before. */
async function joined(edit: (t: Awaited<ReturnType<typeof open>>) => Promise<void>, elapsed = 100) {
  TestBed.resetTestingModule();
  const t = await open(InNodes, { task: SignalNode });
  await edit(t);
  return t.steps.slice(1).map((step, index) => {
    const previous = t.steps[index];
    return previous !== undefined && joinFieldEdits(previous, step, elapsed);
  });
}

describe('joinFieldEdits', () => {
  it('joins what is typed into one field, also a number and a field inside of another', async () => {
    expect(
      await joined(async ({ type }) => {
        await type('title', 'a', 'a');
        await type('title', 'ab', 'a');
        await type('count', '4', 'a');
        await type('count', '42', 'a');
        await type('width', '1', 'a');
        await type('width', '12', 'a');
      }),
    ).toEqual([true, false, true, false, true]);
  });

  it('starts a new step after a pause and in another node', async () => {
    const twice = async ({ type }: Awaited<ReturnType<typeof open>>) => {
      await type('title', 'a', 'a');
      await type('title', 'ab', 'a');
    };
    expect(await joined(twice, 999)).toEqual([true]);
    expect(await joined(twice, 1000)).toEqual([false]);
    expect(
      await joined(async ({ type }) => {
        await type('title', 'a', 'a');
        await type('title', 'a', 'b');
      }),
    ).toEqual([false]);
  });

  it('does not join a switch, a list, several fields, another origin, or what is no edit of data', async () => {
    const commit = (
      t: Awaited<ReturnType<typeof open>>,
      origin: 'user' | 'agent',
      ...all: Record<string, unknown>[]
    ) => {
      for (const data of all) {
        t.flow.runtime.transactions.commit({ nodeChanges: [{ id: 'a', type: 'data', data }] }, { origin });
      }
    };
    const none = async (edit: (t: Awaited<ReturnType<typeof open>>) => void) => {
      const result = await joined((t) => {
        edit(t);
        return Promise.resolve();
      });
      expect(result).toEqual([false]);
    };
    await none((t) => {
      commit(t, 'user', { on: true }, { on: false });
    });
    await none((t) => {
      commit(t, 'user', { list: ['a'] }, { list: [] });
    });
    await none((t) => {
      commit(t, 'user', { title: 'x', count: 8 }, { title: 'y', count: 9 });
    });
    await none((t) => {
      commit(t, 'agent', { title: 'x' }, { title: 'y' });
    });
    await none((t) => {
      t.flow.runtime.nodes.updateNode('a', { position: { x: 1, y: 0 } });
      t.flow.runtime.nodes.updateNode('a', { position: { x: 2, y: 0 } });
    });
  });
});
