import type { FlowDocument } from '@wireloom/primitives';
import {
  PersistenceError,
  fromSnapshot,
  toSnapshot,
  type FlowSnapshot,
  type SnapshotMigrations,
  type StoredDocument,
} from './public-api';

const task = {
  id: 'a',
  type: 'task',
  position: { x: 1, y: 2 },
  data: { title: 'A' },
  measured: { width: 10, height: 20 },
};
const document = {
  nodes: [task, { id: 'b', parentId: 'a', position: { x: 0, y: 0 }, data: {}, style: 'color: red' }],
  edges: [{ id: 'ab', source: 'a', target: 'b', label: 'x' }],
  viewport: { x: 5, y: 6, zoom: 2 },
} satisfies FlowDocument;

/** Why a call was refused. */
const refusal = (call: () => unknown): PersistenceError => {
  try {
    call();
  } catch (error) {
    if (error instanceof PersistenceError) return error;
    throw error;
  }
  throw new Error('It was not refused.');
};
const read = (change: Partial<Record<keyof FlowSnapshot, unknown>>, ...more: [number?, SnapshotMigrations?]) =>
  refusal(() => fromSnapshot({ ...toSnapshot(document), ...change }, ...more));

describe('a snapshot', () => {
  it('has a version and gives back the same document, also as JSON', () => {
    const snapshot = toSnapshot(document, 3);
    expect(snapshot).toEqual({ type: 'wireloom/flow', format: 1, version: 3, ...document });
    expect(fromSnapshot(snapshot, 3)).toEqual(document);
    expect(fromSnapshot(JSON.parse(JSON.stringify(snapshot)), 3)).toEqual(document);
    expect(toSnapshot(document).version).toBe(1);
  });

  it('shares nothing with the flow, and leaves out the selection and what a gesture leaves', () => {
    const snapshot = toSnapshot({
      ...document,
      nodes: [{ ...task, selected: true, dragging: false, resizing: false }],
      edges: [{ id: 'aa', source: 'a', target: 'a', selected: true }],
    });
    expect(snapshot.nodes).toEqual([task]);
    expect(snapshot.edges).toEqual([{ id: 'aa', source: 'a', target: 'a' }]);
    expect(snapshot.nodes[0]?.data).not.toBe(task.data);
  });

  it('keeps fields the library does not know', () => {
    const own = { ...document, nodes: [{ ...document.nodes[0], team: { name: 'blue' } }] } as unknown as FlowDocument;
    expect(fromSnapshot(toSnapshot(own))).toEqual(own);
  });

  it.each([
    ['a function', () => undefined],
    ['an instance of a class', new Date(0)],
    ['a number that is none', Number.NaN],
  ])('is not made with %s in the data, and says where it is', (_name, value) => {
    const error = refusal(() => toSnapshot({ ...document, nodes: [{ ...task, data: { title: 'A', value } }] }));
    expect(error.code).toBe('data');
    expect(error.message).toContain('/nodes/0/data/value');
  });
});

describe('what is read', () => {
  it.each([null, undefined, 'text', 7, [], {}, document])('is a snapshot, and not %j', (value) => {
    expect(refusal(() => fromSnapshot(value)).code).toBe('invalid');
  });

  it.each([{ version: '1' }, { version: undefined }, { version: 1.5 }, { format: null }])(
    'has a version, and not %j',
    (change) => {
      expect(read(change)).toMatchObject({ code: 'invalid', message: 'What is stored has no version.' });
    },
  );

  it('is not newer than the application or the library', () => {
    expect(read({ version: 3 }, 2)).toMatchObject({
      code: 'newer',
      message: 'The snapshot has the version 3, and this application knows 2.',
    });
    expect(read({ format: 2 }).code).toBe('newer');
  });

  it.each([
    ['no nodes', { nodes: undefined }, '/nodes'],
    ['nodes that are no list', { nodes: {} }, '/nodes'],
    ['a node without a position', { nodes: [{ id: 'a', data: {} }] }, '/nodes/0'],
    [
      'a position that is a text',
      { nodes: [{ id: 'a', data: {}, position: { x: '1', y: 0 } }] },
      '/nodes/0/position/x',
    ],
    ['an edge to nowhere', { edges: [{ id: 'a', source: 'a' }] }, '/edges/0'],
    ['a zoom of 0', { viewport: { x: 0, y: 0, zoom: 0 } }, '/viewport/zoom'],
  ])('has not %s', (_name, change, path) => {
    const error = read(change);
    expect(error.code).toBe('invalid');
    expect(error.message).toContain(path);
  });

  it('cannot reach a prototype', () => {
    const text = JSON.stringify(toSnapshot(document)).replace('"title":"A"', '"__proto__":{"admin":true}');
    expect(refusal(() => fromSnapshot(JSON.parse(text))).message).toContain('__proto__');
    expect(({} as Record<string, unknown>)['admin']).toBeUndefined();
  });

  it('has each id once, and no node inside of itself', () => {
    const [a, b] = document.nodes;
    expect(read({ nodes: [a, a], edges: [] }).message).toContain('two nodes');
    expect(read({ edges: [...document.edges, ...document.edges] }).message).toContain('two edges');
    expect(read({ nodes: [{ ...a, parentId: 'b' }, b] }).message).toContain('inside of itself');
    expect(read({ nodes: [{ ...a, parentId: 'a' }] }).message).toContain('"a"');
    // A parent that is not there is something the flow can live with.
    expect(fromSnapshot({ ...toSnapshot(document), nodes: [b] }).nodes).toEqual([b]);
  });
});

describe('a snapshot of an older version', () => {
  /** Version 1 had a name where version 2 has a title, and version 3 has the state in the type. */
  const migrations = {
    1: ({ nodes, ...rest }: StoredDocument): StoredDocument => ({
      ...rest,
      nodes: nodes.map((node) => ({ ...node, data: { title: (node['data'] as { name: string }).name } })),
    }),
    2: ({ nodes, ...rest }: StoredDocument): StoredDocument => ({
      ...rest,
      nodes: nodes.map((node) => ({ ...node, type: 'task' })),
    }),
  };
  const old = {
    type: 'wireloom/flow',
    format: 1,
    version: 1,
    // Without a type and with a field that is gone: only the current version has to be in order.
    nodes: [{ id: 'a', type: 7, position: { x: 0, y: 0 }, data: { name: 'A' } }],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };

  it('is read after its migrations have run, one after the other', () => {
    expect(fromSnapshot(old, 3, migrations).nodes).toEqual([
      { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: { title: 'A' } },
    ]);
    const second = { ...old, version: 2, nodes: [{ ...old.nodes[0], data: { title: 'B' } }] };
    expect(fromSnapshot(second, 3, migrations).nodes[0]?.data).toEqual({ title: 'B' });
  });

  it('is refused when a migration is missing, throws, or makes something that is not in order', () => {
    expect(refusal(() => fromSnapshot(old, 4, migrations))).toMatchObject({
      code: 'migration',
      message: 'There is no migration from version 3.',
    });
    const cause = new Error('no name');
    const broken = {
      1: () => {
        throw cause;
      },
    };
    expect(refusal(() => fromSnapshot(old, 2, broken))).toMatchObject({ code: 'migration', cause });
    expect(refusal(() => fromSnapshot(old, 2, { 1: migrations[1] })).code).toBe('invalid');
  });
});
