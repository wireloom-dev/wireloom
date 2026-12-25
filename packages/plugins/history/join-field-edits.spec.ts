import { OnFlow, open } from './history-page.test-d';
import { joinFieldEdits } from './public-api';

type Opened = Awaited<ReturnType<typeof open<OnFlow>>>;

/** Writes data as a form in a node does, one transaction for each. */
const write =
  (id: string, ...all: Record<string, unknown>[]) =>
  ({ flow }: Opened): void => {
    for (const data of all) {
      flow.runtime.transactions.commit({ nodeChanges: [{ id, type: 'data', data }] }, { origin: 'user' });
    }
  };

/** Which transactions of some edits are one step with the one before. */
async function joined(edit: (t: Opened) => void, elapsed = 100): Promise<boolean[]> {
  const t = await open(OnFlow);
  edit(t);
  return t.steps.slice(1).map((step, index) => {
    const previous = t.steps[index];
    return previous !== undefined && joinFieldEdits(previous, step, elapsed);
  });
}

describe('joinFieldEdits', () => {
  it('joins what is typed into one field, also a number and a field inside of another', async () => {
    const fields = [{ title: 'a' }, { title: 'ab' }, { count: 4 }, { count: 42 }];
    const nested = [{ size: { width: '1', unit: 'px' } }, { size: { width: '12', unit: 'px' } }];
    // The first width comes with the whole object, so it is not what somebody has typed.
    expect(await joined(write('a', ...fields, ...nested, { size: { width: '123', unit: 'px' } }))).toEqual([
      true,
      false,
      true,
      false,
      false,
      true,
    ]);
  });

  it.each([
    [999, true],
    [1000, false],
  ])('with %i ms in between: %s', async (elapsed, expected) => {
    expect(await joined(write('a', { title: 'a' }, { title: 'ab' }), elapsed)).toEqual([expected]);
  });

  it.each<[string, (t: Opened) => void]>([
    [
      'the same field of another node',
      (t) => {
        write('a', { title: 'a' })(t);
        write('b', { title: 'a' })(t);
      },
    ],
    ['a switch', write('a', { on: true }, { on: false })],
    ['a list', write('a', { list: ['a'] }, { list: [] })],
    ['several fields at once', write('a', { title: 'x', count: 8 }, { title: 'y', count: 9 })],
    [
      'what an agent writes',
      ({ flow }) => {
        for (const title of ['x', 'y']) {
          flow.runtime.transactions.commit(
            { nodeChanges: [{ id: 'a', type: 'data', data: { title } }] },
            { origin: 'agent' },
          );
        }
      },
    ],
    [
      'what is no edit of data',
      ({ flow }) => {
        for (const x of [1, 2]) flow.runtime.nodes.updateNode('a', { position: { x, y: 0 } });
      },
    ],
  ])('does not join %s', async (_, edit) => {
    expect(await joined(edit)).toEqual([false]);
  });
});
