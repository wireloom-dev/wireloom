import { LocalAwareness } from './public-api';
import { OnFlow, noClients, open, type Client } from './collab-page.test-d';

afterEach(noClients);

/** One flow, and somebody else who says whatever the test wants. */
async function withOther() {
  const own = new LocalAwareness(1);
  const other = new LocalAwareness(2);
  const disconnect = own.connect(other);
  const client = await open(OnFlow, ({ awareness, user }) => {
    awareness.set(own);
    user.set({ name: 'Ada', color: '#112233' });
  });
  const say = async (presence: unknown) => {
    other.setLocalStateField('wireloom', presence);
    await client.flow.settle();
  };
  const heard = () => other.getStates().get(1)?.['wireloom'] as Record<string, unknown>;
  return { ...client, own, other, disconnect, say, heard };
}

const presence = {
  name: 'Ben',
  color: '#ffcc00',
  cursor: { x: 100, y: 50 },
  nodes: ['a'],
  edges: ['ab'],
  viewport: { x: 1, y: 2, zoom: 1, width: 300, height: 200 },
};
const all = ({ root }: Pick<Client, 'root'>, name: string) => [
  ...root.querySelectorAll<HTMLElement>(`.wl-collab-${name}`),
];

describe('what the others are told', () => {
  it('is who is here, what is selected and what is visible', async () => {
    const { flow, heard, page } = await withOther();
    const { width, height } = flow.runtime.viewport.size();
    expect(heard()).toEqual({
      name: 'Ada',
      color: '#112233',
      cursor: null,
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1, width, height },
    });
    flow.runtime.selection.replace({ nodes: ['a'], edges: ['ab'] });
    page.user.set({ name: 'x'.repeat(39) + '\u{1F600}'.repeat(5) });
    await flow.settle();
    await flow.advance(50);
    expect(heard()).toMatchObject({ nodes: ['a'], edges: ['ab'], name: `${'x'.repeat(39)}\u{1F600}` });
    expect(heard()).not.toHaveProperty('color');
  });

  it('is the pointer in flow coordinates at every zoom, over the canvas, over a node, in a drag, and not outside', async () => {
    const { flow, heard, root } = await withOther();
    await flow.runtime.viewport.setViewport({ x: 100, y: 50, zoom: 0.5 });
    const { driver } = flow;
    const pane = root.querySelector('.angular-flow__pane');
    if (!pane) throw new Error('no pane');
    driver.move({ x: 200, y: 100 }, { on: pane });
    await flow.advance(60);
    expect(heard()['cursor']).toEqual({ x: 200, y: 100 });
    const { element } = flow.node('a');
    driver.move({ x: 110, y: 60 }, { on: element });
    await flow.advance(60);
    expect(heard()['cursor']).toEqual({ x: 20, y: 20 });
    driver.down({ x: 110, y: 60 }, { on: element });
    driver.move({ x: 130, y: 60 });
    driver.move({ x: 150, y: 60 });
    await flow.advance(60);
    expect(heard()['cursor']).toEqual({ x: 100, y: 20 });
    driver.up();
    // The browser says it once the pointer is free again.
    root.querySelector('wire-loom')?.dispatchEvent(new PointerEvent('pointerleave', { pointerId: 1 }));
    await flow.advance(60);
    expect(heard()['cursor']).toBeNull();
  });

  it('is sent at most every 50 ms, and the last one always', async () => {
    const { flow, own, heard } = await withOther();
    await flow.advance(100);
    const sent = vi.spyOn(own, 'setLocalStateField');
    for (let x = 1; x <= 20; x += 1) {
      void flow.runtime.viewport.setViewport({ x, y: 0, zoom: 1 });
      await flow.advance(10);
    }
    expect(sent.mock.calls.length).toBeLessThanOrEqual(5);
    expect(sent.mock.calls.length).toBeGreaterThanOrEqual(3);
    await flow.advance(50);
    expect(heard()['viewport']).toMatchObject({ x: 20 });
    const count = sent.mock.calls.length;
    await flow.advance(500);
    expect(sent).toHaveBeenCalledTimes(count);
  });

  it('ends with the flow, and with another connection', async () => {
    const { page, flow, other, heard } = await withOther();
    const next = new LocalAwareness(9);
    page.awareness.set(next);
    await flow.settle();
    expect(heard()).toBeNull();
    expect(next.getLocalState()).toMatchObject({ wireloom: { name: 'Ada' } });
    page.shown.set(false);
    await flow.settle();
    expect(next.getLocalState()).toEqual({ wireloom: null });
    other.setLocalStateField('wireloom', presence);
  });
});

describe('what is shown of the others', () => {
  it('is the cursor with the name, and a frame around the selection, which leaves the own one alone', async () => {
    const client = await withOther();
    const { say, collab, flow } = client;
    await say(presence);
    expect(collab.participants()).toEqual([
      {
        clientId: 2,
        name: 'Ben',
        color: '#ffcc00',
        cursor: { x: 100, y: 50 },
        selection: { nodes: ['a'], edges: ['ab'] },
        viewport: presence.viewport,
      },
    ]);
    const [cursor] = all(client, 'cursor');
    expect(cursor?.style.transform).toBe('translate(100px, 50px) scale(1)');
    const [name] = all(client, 'name');
    expect(name?.textContent).toBe('Ben');
    expect(name?.style.color).toBe('rgb(0, 0, 0)');
    const [selection] = all(client, 'selection');
    const { x, y, x2, y2 } = flow.runtime.nodes.geometry('a')?.bounds ?? { x: NaN, y: 0, x2: 0, y2: 0 };
    const path = selection?.querySelector('path')?.getAttribute('d');
    expect(path).toContain(`M${String(x)},${String(y)}H${String(x2)}V${String(y2)}H${String(x)}Z`);
    // The line of the edge comes after the frame.
    expect(path?.match(/M/g)).toHaveLength(2);
    expect(flow.runtime.selection.nodeIds()).toEqual([]);
    expect(flow.runtime.selection.edgeIds()).toEqual([]);

    const picture = cursor?.closest('[aria-hidden="true"]') as HTMLElement | null;
    expect(picture?.style.pointerEvents).toBe('none');
    await flow.runtime.viewport.setViewport({ x: 0, y: 0, zoom: 2 });
    await flow.settle();
    expect(cursor?.style.transform).toBe('translate(100px, 50px) scale(0.5)');
  });

  it('is nothing of a node that is hidden or gone, nor of somebody without a cursor or a name', async () => {
    const client = await withOther();
    const { say, flow } = client;
    await say({ ...presence, nodes: ['a', 'gone'], edges: ['gone'] });
    expect(all(client, 'selection')).toHaveLength(1);
    flow.runtime.nodes.updateNode('a', { hidden: true });
    await say({ ...presence, name: '', edges: ['ab'] });
    expect(all(client, 'selection')).toHaveLength(0);
    expect(all(client, 'cursor')).toHaveLength(1);
    expect(all(client, 'name')).toHaveLength(0);
    await say({ ...presence, cursor: null });
    expect(all(client, 'cursor')).toHaveLength(0);
  });

  it('goes with the client', async () => {
    const client = await withOther();
    await client.say(presence);
    client.disconnect();
    await client.flow.settle();
    expect(client.collab.participants()).toEqual([]);
    expect(all(client, 'cursor')).toHaveLength(0);
  });

  it('is text and plain numbers, whatever somebody sends', async () => {
    const client = await withOther();
    const { say, collab } = client;
    await say({
      name: `<img src=x onerror=alert(1)>${'x'.repeat(5000)}`,
      color: 'red;background:url(//evil)',
      cursor: { x: Infinity, y: 0 },
      nodes: Array.from({ length: 5000 }, String),
      edges: [1, 2],
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    expect(collab.participants()).toEqual([
      {
        clientId: 2,
        name: `<img src=x onerror=alert(1)>${'x'.repeat(12)}`,
        color: expect.stringMatching(/^#[\da-f]{6}$/) as unknown,
        cursor: null,
        selection: { nodes: [], edges: [] },
        viewport: null,
      },
    ]);
    await say({ ...presence, name: '<b>Ben</b>' });
    expect(client.root.querySelector('.wl-collab b')).toBeNull();
    for (const nothing of [null, 'Ben', 5, undefined]) {
      await say(nothing);
      expect(collab.participants()).toEqual([]);
    }
    await say([]);
    expect(collab.participants()).toMatchObject([{ name: '', cursor: null }]);
  });

  it('is one of several, each with a colour, and one who says nothing new stays the same object', async () => {
    const { say, collab, own, flow } = await withOther();
    const third = new LocalAwareness(3);
    own.connect(third);
    third.setLocalStateField('wireloom', { ...presence, name: 'Cem', color: undefined });
    await say(presence);
    const [ben, cem] = collab.participants();
    expect([ben?.name, cem?.name]).toEqual(['Ben', 'Cem']);
    expect(cem?.color).toMatch(/^#/);
    third.setLocalStateField('wireloom', { ...presence, name: 'Cem', cursor: { x: 1, y: 1 } });
    await flow.settle();
    expect(collab.participants()[0]).toBe(ben);
    expect(collab.participants()[1]?.cursor).toEqual({ x: 1, y: 1 });
  });
});

it('works without an awareness, and injectCollab() without the directive says nobody is there', async () => {
  const { flow, collab } = await open(OnFlow);
  await flow.advance(100);
  expect(collab.participants()).toEqual([]);
});
