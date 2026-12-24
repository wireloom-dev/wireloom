import { TestBed } from '@angular/core/testing';
import * as fc from 'fast-check';
import { applyUpdate } from 'yjs';
import { OnFlow, noClients, open, startNodes, type Client } from './collab-page.test-d';

afterEach(noClients);

const network = {};
const clients = 3;

const pick = <T>(list: readonly T[], at: number): T | undefined => list[at % Math.max(list.length, 1)];

const edits = {
  move({ flow: { runtime } }: Client, id: string | undefined, _: string | undefined, one: number, two: number) {
    if (id !== undefined) runtime.nodes.updateNode(id, { position: { x: one, y: two } });
  },
  addNode({ flow: { runtime }, doc }: Client, id: string | undefined, _: string | undefined, one: number, two: number) {
    const parent = two % 2 === 0 && id !== undefined ? { parentId: id } : {};
    runtime.nodes.addNodes({
      id: `${String(doc.clientID)}-${String(runtime.nodes.ids().length)}-${String(one)}`,
      ...parent,
      position: { x: one, y: two },
      data: {},
    });
  },
  removeNode({ flow: { runtime } }: Client, id: string | undefined) {
    if (id !== undefined) void runtime.deletion.deleteElements({ nodes: [{ id }] });
  },
  connect({ flow: { runtime } }: Client, id: string | undefined, other: string | undefined) {
    if (id === undefined || other === undefined) return;
    const edge = { id: `${id}>${other}`, source: id, target: other };
    // Two people can add the same one. One person cannot, but does not see one that is hidden.
    if (!runtime.edges.ids().includes(edge.id)) runtime.edges.addEdges(edge);
  },
  removeEdge({ flow: { runtime } }: Client, _: string | undefined, __: string | undefined, one: number) {
    const id = pick(runtime.edges.ids(), one);
    if (id !== undefined) void runtime.deletion.deleteElements({ edges: [{ id }] });
  },
  data({ flow: { runtime } }: Client, id: string | undefined, _: string | undefined, one: number, two: number) {
    if (id !== undefined)
      runtime.nodes.updateNodeData(id, { [`key${String(two % 3)}`]: one }, { replace: one % 5 === 0 });
  },
  unset({ flow: { runtime } }: Client, id: string | undefined, _: string | undefined, one: number, two: number) {
    if (id === undefined) return;
    if (one % 2 === 0) runtime.nodes.updateNode(id, { zIndex: two });
    else runtime.transactions.commit({ nodeChanges: [{ id, type: 'update', item: {}, unset: ['zIndex'] }] });
  },
  parent({ flow: { runtime } }: Client, id: string | undefined, other: string | undefined, one: number) {
    if (id === undefined || other === undefined) return;
    // Nobody puts a node into itself. Two people can do it together.
    const within = new Set<string>();
    for (let at: string | undefined = other; at && !within.has(at); at = runtime.nodes.node(at)?.parentId)
      within.add(at);
    if (one % 3 === 0) runtime.nodes.changeParent(id, null);
    else if (!within.has(id)) runtime.nodes.changeParent(id, other);
  },
  order({ flow: { runtime } }: Client, id: string | undefined, _: string | undefined, one: number) {
    runtime.nodes.setNodes((nodes) => {
      const rest = nodes.filter((node) => node.id !== id);
      return [...rest.slice(0, one % 7), ...nodes.filter((node) => node.id === id), ...rest.slice(one % 7)];
    });
  },
  /** Rougher than the history plugin, which looks at what others have done since. */
  undo({ flow: { runtime }, steps }: Client) {
    const last = steps.filter(({ meta }) => !['remote', 'history'].includes(meta.origin)).at(-1);
    if (last) runtime.transactions.commit(last.inverse, { origin: 'history' });
  },
};

/** The child is free, because the flow warns of one that has lost its parent and cannot leave it. */
const begin = () =>
  open(OnFlow, ({ nodes }) => {
    nodes.set(startNodes().filter(({ id }) => id !== 'child'));
    nodes.update((nodes) => [...nodes, { id: 'child', parentId: 'group', position: { x: 20, y: 60 }, data: {} }]);
  });

/** What somebody does. The numbers choose among what is there at that moment. */
const edit = fc.tuple(
  fc.nat(clients - 1),
  fc.constantFrom(...(Object.keys(edits) as (keyof typeof edits)[])),
  fc.nat(100),
  fc.nat(100),
);
/** Somebody gets one of the updates on the way to it: any of them, and it may come again later. */
const delivery = fc.record({ to: fc.nat(clients - 1), at: fc.nat(1000), isAgain: fc.boolean() });

function hasNoLooseEnds({ flow: { runtime } }: Client): void {
  const ids = new Set(runtime.nodes.ids());
  for (const { source, target } of runtime.edges.list()) {
    expect(ids).toContain(source);
    expect(ids).toContain(target);
  }
  for (const { parentId } of runtime.nodes.list()) if (parentId) expect(ids).toContain(parentId);
}

it('ends the same for three clients, whatever they do and in whatever order the updates arrive', async () => {
  await fc.assert(
    fc.property(fc.array(fc.oneof(edit, edit, delivery), { minLength: 10, maxLength: 60 }), async (steps) => {
      const all = [await begin(), await begin(), await begin()];
      const ways = all.map((): Uint8Array[] => []);
      for (const [index, { doc }] of all.entries()) {
        doc.on('update', (update: Uint8Array, origin: unknown) => {
          if (origin === network) return;
          for (const [to, way] of ways.entries()) if (to !== index) way.push(update);
        });
      }
      // The clients have begun by themselves, with the same diagram.
      for (const step of steps) {
        if (Array.isArray(step)) {
          const [index, name, one, two] = step;
          const client = all[index];
          if (!client) continue;
          const ids = client.flow.runtime.nodes.ids();
          edits[name](client, pick(ids, one), pick(ids, two), one, two);
          // A deletion asks whether it may first.
          await Promise.resolve();
          hasNoLooseEnds(client);
        } else {
          const { to, at, isAgain } = step;
          const [client, way] = [all[to], ways[to]];
          const update = way && pick(way, at);
          if (!client || !update) continue;
          applyUpdate(client.doc, update, network);
          if (!isAgain) way.splice(at % way.length, 1);
          hasNoLooseEnds(client);
        }
      }
      for (const { flow } of all) await flow.settle();
      for (const [to, way] of ways.entries()) {
        const client = all[to];
        for (const update of way.reverse()) if (client) applyUpdate(client.doc, update, network);
      }
      for (const { flow } of all) await flow.settle();
      const [first, ...others] = all;
      if (!first) return;
      hasNoLooseEnds(first);
      for (const other of others) {
        expect(other.map.toJSON()).toEqual(first.map.toJSON());
        expect(other.diagram()).toEqual(first.diagram());
      }
      for (const { fixture, page } of all) {
        // The flow has its own word about a child that `undo` above brings back without its parent.
        expect(page.errors.filter((message) => !/^The parent .* does not exist/.test(message))).toEqual([]);
        fixture.destroy();
      }
      // It keeps every page until then.
      TestBed.resetTestingModule();
      noClients();
    }),
    { seed: 408, numRuns: 12 },
  );
}, 60_000);
