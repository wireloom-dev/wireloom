import { Doc, Map as YMap, Text } from 'yjs';
import { OnFlow, connect, noClients, open, startNodes } from './collab-page.test-d';

afterEach(noClients);

/** A client that writes into the document whatever it likes. */
async function hostile() {
  const client = await open(OnFlow);
  const doc = new Doc();
  connect(client.doc, doc);
  const map = doc.getMap<unknown>('wireloom');
  return {
    ...client,
    other: map,
    put: (key: string, fields: Record<string, unknown>) => {
      const element = new YMap<unknown>(Object.entries(fields));
      map.set(key, element);
      return element;
    },
    of: (key: string) => map.get(key) as YMap<unknown>,
  };
}
const position = { x: 1, y: 2 };

it('leaves out what is not in order, says so once for each update, and takes the rest', async () => {
  const { flow, page, other, put } = await hostile();
  other.doc?.transact(() => {
    put('n:good', { position, $order: 9, unknown: { of: ['a newer version'] } });
    put('n:', { position });
    put('n:no-position', {});
    put('n:not-a-number', { position: { x: 'left', y: 0 } });
    put('n:endless', { position: { x: Infinity, y: NaN } });
    put('n:shared-type', { position, className: new Text('red') });
    put('n:proto', { position, 'data.__proto__': { polluted: true } });
    put('e:good', { source: 'a', target: 'good' });
    put('e:half', { source: 'a' });
    put('e:numbers', { source: 1, target: 2 });
    other.set('n:text', 'a node');
    other.set('e:null', null);
    other.set('n', new YMap());
    other.set('', 1);
    other.set('x:unknown', { a: 1 });
  });
  await flow.settle();
  expect(flow.nodeIds()).toEqual(['a', 'b', 'group', 'child', 'good']);
  expect(flow.runtime.nodes.node('good')).toMatchObject({ id: 'good', position, unknown: { of: ['a newer version'] } });
  expect(flow.edgeIds()).toEqual(['ab', 'good']);
  expect(page.errors).toHaveLength(1);
  expect(page.errors[0]).toMatch(/Left out.*and \d+ more/s);
  expect({}).not.toHaveProperty('polluted');
});

it('takes a broken element away and gives it back when somebody has repaired it', async () => {
  const { flow, page, of, diagram } = await hostile();
  of('n:a').set('position', 'here');
  await flow.settle();
  expect(flow.nodeIds()).toEqual(['b', 'group', 'child']);
  expect(flow.edgeIds()).toEqual([]);
  expect(page.errors[0]).toContain('node "a" /position');
  of('n:a').delete('position');
  of('n:a').set('position', { x: 7, y: 7 });
  await flow.settle();
  expect(diagram().nodes[0]).toEqual({ id: 'a', position: { x: 7, y: 7 }, data: { label: 'A' } });
  expect(flow.edgeIds()).toEqual(['ab']);
});

it('does not take what belongs to each client alone, nor another id', async () => {
  const { flow, of } = await hostile();
  const before = flow.runtime.nodes.node('a');
  for (const [name, value] of Object.entries({
    id: 'b',
    selected: true,
    dragging: true,
    resizing: true,
    measured: { width: 1, height: 1 },
    data: { label: 'whole' },
  })) {
    of('n:a').set(name, value);
  }
  of('n:a').set('$order', 'first');
  await flow.settle();
  expect(flow.runtime.nodes.node('a')).toEqual(before);
});

it('takes everything away when somebody has cleared the map, and does not fill it again', async () => {
  const { flow, other, page } = await hostile();
  other.clear();
  await flow.settle();
  expect(flow.nodeIds()).toEqual([]);
  expect(page.nodes()).toEqual([]);
  expect(other.size).toBe(0);
});

it('ends where a newer version has written, and leaves the document alone', async () => {
  const { flow, other, page } = await hostile();
  other.set('format', 2);
  await flow.settle();
  expect(page.errors[0]).toContain('newer version');
  await flow.node('a').drag({ x: 10, y: 0 });
  expect((other.get('n:a') as YMap<unknown>).get('position')).toEqual({ x: 0, y: 0 });

  const late = await open(OnFlow, ({ doc }) => {
    doc.set(other.doc ?? undefined);
  });
  expect(late.page.errors[0]).toContain('newer version');
  expect(late.diagram().nodes).toEqual(startNodes());
});

it('keeps what cannot be shared for itself, says so, and sends the rest', async () => {
  const { flow, page, other } = await hostile();
  const onClick = (): void => undefined;
  flow.runtime.nodes.updateNodeData('a', { onClick, label: 'new' });
  flow.runtime.nodes.addNodes([
    { id: 'half', position, data: { onClick, label: 'half' } },
    { id: 'nowhere', position: { x: NaN, y: 0 }, data: {} },
  ]);
  await flow.settle();
  expect(other.toJSON()).toMatchObject({ 'n:a': { 'data.label': 'new' }, 'n:half': { 'data.label': 'half' } });
  expect(other.has('n:nowhere')).toBe(false);
  expect(page.errors.filter((message) => message.includes('cannot be shared'))).toHaveLength(2);
  // Neither does an edit of somebody else take it away.
  (other.get('n:a') as YMap<unknown>).set('data.label', 'theirs');
  (other.get('n:a') as YMap<unknown>).set('zIndex', 5);
  await flow.settle();
  expect(flow.runtime.nodes.node('a')).toMatchObject({ zIndex: 5, data: { onClick, label: 'theirs' } });
});
