import { Doc, Map as YMap } from 'yjs';
import { OnFlow, connect, inDoc, noClients, open } from './collab-page.test-d';

afterEach(noClients);

const count = 5000;

/** A document with many nodes in rows, each joined to the next one. */
function large(): Doc {
  const doc = new Doc();
  const map = doc.getMap<unknown>('wireloom');
  doc.transact(() => {
    map.set('format', 1);
    for (let index = 0; index < count; index += 1) {
      const position = { x: (index % 100) * 200, y: Math.floor(index / 100) * 100 };
      const id = String(index);
      map.set(`n:${id}`, new YMap<unknown>(Object.entries({ position, $order: index, 'data.label': id })));
      const next = String((index + 1) % count);
      map.set(`e:${id}`, new YMap<unknown>(Object.entries({ source: id, target: next, $order: index })));
    }
  });
  return doc;
}

it('loads 5,000 nodes in one transaction, and does not walk them for the move of one', async () => {
  const doc = large();
  const { flow, steps, map } = await open(OnFlow, (page) => {
    page.doc.set(doc);
    page.nodes.set([]);
    page.edges.set([]);
  });
  expect(flow.runtime.nodes.ids()).toHaveLength(count);
  expect(steps).toHaveLength(1);
  steps.length = 0;

  const other = new Doc();
  connect(doc, other);
  const node = other.getMap<YMap<unknown>>('wireloom').get('n:42');
  const reads = vi.spyOn(YMap.prototype, 'get');
  const lists = [vi.spyOn(flow.runtime.nodes, 'list'), vi.spyOn(flow.runtime.edges, 'list')];
  node?.set('position', { x: 1, y: 2 });
  expect(steps).toMatchObject([{ nodeChanges: [{ id: '42', type: 'position' }], edgeChanges: [] }]);
  // Looking at it is a handful of reads and no list of all.
  expect(reads.mock.calls.length).toBeLessThan(20);
  for (const list of lists) expect(list).not.toHaveBeenCalled();

  // Nor does my own move of one.
  reads.mockClear();
  flow.runtime.nodes.updateNode('43', { position: { x: 3, y: 4 } });
  expect(reads.mock.calls.length).toBeLessThan(20);
  for (const list of lists) expect(list).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  expect(inDoc(map, 'n:43')).toMatchObject({ position: { x: 3, y: 4 } });
  // It takes about 5 s alone, and much longer beside other suites on a busy machine.
}, 120_000);
