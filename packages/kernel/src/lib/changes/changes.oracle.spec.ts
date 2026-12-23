import { arbitraries, changes as upstream, differential, type Deviation } from '@wireloom/oracle';
import * as fc from 'fast-check';

import type { EdgeBase, EdgeChange, NodeBase, NodeChange } from '../model/index.js';
import {
  addChange,
  applyEdgeChanges,
  applyNodeChanges,
  dataChange,
  dimensionChange,
  EdgeChangeset,
  getDeselectionChanges,
  getSelectionChanges,
  NodeChangeset,
  positionChange,
  removeChange,
  replaceChange,
  selectionChange,
  updateChange,
} from './index.js';

type UpstreamNode = Parameters<typeof upstream.applyNodeChanges>[0][number];
type UpstreamNodeChange = NonNullable<ConstructorParameters<typeof upstream.NodeChangeset>[0]>[number];
type UpstreamEdge = Parameters<typeof upstream.applyEdgeChanges>[0][number];
type UpstreamEdgeChange = NonNullable<ConstructorParameters<typeof upstream.EdgeChangeset>[0]>[number];

const id = fc.string();
const flag = fc.boolean();
const data = fc.dictionary(fc.string(), fc.integer(), { noNullPrototype: true });

differential(
  'changes.create',
  fc.record({
    id,
    selected: flag,
    replace: flag,
    position: arbitraries.position(),
    dimensions: arbitraries.dimensions(),
    data,
  }),
  (input) => [
    selectionChange(input.id, input.selected),
    positionChange(input.id, input.position),
    dimensionChange(input.id, input.dimensions),
    removeChange(input.id),
    addChange({ id: input.id, data: input.data }),
    replaceChange({ id: input.id, data: input.data }),
    updateChange<NodeBase>(input.id, { position: input.position }),
    input.replace ? dataChange(input.id, input.data, true) : dataChange(input.id, input.data),
  ],
  (input) => [
    upstream.selectionChange(input.id, input.selected),
    upstream.positionChange(input.id, input.position),
    upstream.dimensionChange(input.id, input.dimensions),
    upstream.removeChange(input.id),
    upstream.addChange({ id: input.id, data: input.data }),
    upstream.replaceChange({ id: input.id, data: input.data }),
    upstream.updateChange<UpstreamNode>(input.id, { position: input.position }),
    input.replace ? upstream.dataChange(input.id, input.data, true) : upstream.dataChange(input.id, input.data),
  ],
);

const selectable = fc.record({
  items: fc
    .array(fc.record({ selected: flag }, { requiredKeys: [] }), { maxLength: 8 })
    .map((list) => new Map(list.map((item, index) => [`n${String(index)}`, { ...item, id: `n${String(index)}` }]))),
  ids: fc.uniqueArray(fc.constantFrom('n0', 'n1', 'n2', 'n3', 'missing')).map((list) => new Set(list)),
});

differential(
  'changes.getSelectionChanges',
  selectable,
  ({ items, ids }) => [getSelectionChanges(items, ids), getSelectionChanges(items)],
  ({ items, ids }) => [upstream.getSelectionChanges(items, ids), upstream.getSelectionChanges(items)],
);

differential(
  'changes.getDeselectionChanges',
  selectable,
  ({ items, ids }) => [
    getDeselectionChanges(items, ids),
    getDeselectionChanges(items),
    getDeselectionChanges(items, null),
  ],
  ({ items, ids }) => [
    upstream.getDeselectionChanges(items, ids),
    upstream.getDeselectionChanges(items),
    upstream.getDeselectionChanges(items, null),
  ],
);

/** Ids the generator also gives to added elements, so that changes meet elements that are being added. */
const ADDED = ['a0', 'a1'];

const nodeInput = fc
  .tuple(arbitraries.nodes({ maxLength: 6 }), flag)
  .map(([nodes, taken]) =>
    // Sometimes an id that is added is there already.
    taken ? [...nodes, { id: 'a0', position: { x: 1, y: 2 }, data: { own: true } }] : nodes,
  )
  .chain((nodes) =>
    fc.record({
      nodes: fc.constant(nodes),
      list: arbitraries.nodeChanges([...nodes.map((node) => node.id), ...ADDED], { maxLength: 12 }),
    }),
  );

const edgeInput = arbitraries.edges(['n0', 'n1'], { maxLength: 6 }).chain((edges) =>
  fc.record({
    edges: fc.constant(edges),
    list: arbitraries.edgeChanges([...edges.map((edge) => edge.id), ...ADDED], { maxLength: 12 }),
  }),
);

type AnyListItem = { id: string; type: string; index?: number };

const withoutIndex = <T extends { list: AnyListItem[] }>(input: T): T => ({
  ...input,
  list: input.list.map((change) => {
    const plain = { ...change };
    delete plain.index;
    return plain;
  }),
});

const ourNodes = ({ nodes, list }: { nodes: UpstreamNode[]; list: UpstreamNodeChange[] }): NodeBase[] =>
  applyNodeChanges(nodes as NodeBase[], list as NodeChange<NodeBase>[]);
const theirNodes = ({ nodes, list }: { nodes: UpstreamNode[]; list: UpstreamNodeChange[] }): UpstreamNode[] =>
  upstream.applyNodeChanges(nodes, new upstream.NodeChangeset(list));
const ourEdges = ({ edges, list }: { edges: UpstreamEdge[]; list: UpstreamEdgeChange[] }): EdgeBase[] =>
  applyEdgeChanges(edges as EdgeBase[], list as EdgeChange<EdgeBase>[]);
const theirEdges = ({ edges, list }: { edges: UpstreamEdge[]; list: UpstreamEdgeChange[] }): UpstreamEdge[] =>
  upstream.applyEdgeChanges(edges, new upstream.EdgeChangeset(list));

differential('changes.applyNodeChanges', nodeInput.map(withoutIndex), ourNodes, theirNodes, { runs: 500 });
differential('changes.applyEdgeChanges', edgeInput.map(withoutIndex), ourEdges, theirEdges, { runs: 500 });

/** The upstream result with the added elements taken from the end and inserted at the index of their change. */
function atIndex<Input extends { list: AnyListItem[] }>(before: (input: Input) => { id: string }[]): Deviation<Input> {
  return {
    adr: 'ADR-0015',
    reason: 'An `add` change that carries an `index` is inserted there; the inverse of a removal needs it.',
    expect: (input, theirs) => {
      const old = new Set(before(input).map((element) => element.id));
      const index = new Map(input.list.filter(({ type }) => type === 'add').map((add) => [add.id, add.index]));
      const elements = theirs as { id: string }[];
      const result = elements.filter((element) => old.has(element.id));
      for (const element of elements.filter((candidate) => !old.has(candidate.id))) {
        result.splice(index.get(element.id) ?? result.length, 0, element);
      }
      return result;
    },
  };
}

differential('changes.applyNodeChanges with an index', nodeInput, ourNodes, theirNodes, {
  runs: 500,
  deviation: atIndex(({ nodes }) => nodes),
});
differential('changes.applyEdgeChanges with an index', edgeInput, ourEdges, theirEdges, {
  runs: 500,
  deviation: atIndex(({ edges }) => edges),
});

type Step = { op: 'add' | 'addMany' | 'remove' | 'removeForElement' | 'clear' | 'none'; at: number };
const steps = fc.array(
  fc.record<Step>({
    op: fc.constantFrom('add', 'add', 'add', 'addMany', 'remove', 'removeForElement', 'clear', 'none'),
    at: fc.nat({ max: 11 }),
  }),
  { maxLength: 16 },
);

type Script<Change> = {
  add: (change: Change | Change[]) => void;
  remove: (change: Change) => void;
  removeForElement: (id: string) => void;
  clear: () => void;
  look: () => unknown;
};

/** Runs the same script of calls on both classes and returns what was visible after every call. */
function play<Change extends { id: string }>(changeset: Script<Change>, list: Change[], script: Step[]): unknown[] {
  return script.map(({ op, at }) => {
    const change = list[at % Math.max(list.length, 1)];
    if (op === 'clear') changeset.clear();
    else if (op === 'addMany') changeset.add(list.slice(at));
    else if (change && op === 'removeForElement') changeset.removeForElement(change.id);
    else if (change && op === 'remove') changeset.remove(change);
    else if (change && op === 'add') changeset.add(change);
    return changeset.look();
  });
}

const TYPES = ['add', 'remove', 'replace', 'update', 'data', 'position', 'dimensions', 'select'] as const;
const EDGE_TYPES = ['add', 'remove', 'replace', 'update', 'data', 'select'] as const;

differential(
  'changes.NodeChangeset',
  fc.tuple(nodeInput.map(withoutIndex), steps).map(([input, script]) => ({ ...input, script })),
  ({ nodes, list, script }) => {
    const changeset = new NodeChangeset<NodeBase>();
    const look = (): unknown => [
      changeset.toArray(),
      [...changeset],
      changeset.isEmpty(),
      TYPES.map((type) => changeset.getByType(type)),
      [changeset.getNewNodes(), changeset.getNewElements()],
      [changeset.getForNode('n0'), changeset.getForElement('a0')],
      changeset.applyTo(nodes),
    ];
    return play(bind(changeset, look), list as NodeChange<NodeBase>[], script);
  },
  ({ nodes, list, script }) => {
    const changeset = new upstream.NodeChangeset();
    const look = (): unknown => [
      changeset.toArray(),
      [...changeset],
      changeset.isEmpty(),
      TYPES.map((type) => changeset.getByType(type)),
      [changeset.getNewNodes(), changeset.getNewElements()],
      [changeset.getForNode('n0'), changeset.getForElement('a0')],
      changeset.applyTo(nodes),
    ];
    return play(bind(changeset, look), list, script);
  },
);

differential(
  'changes.EdgeChangeset',
  fc.tuple(edgeInput.map(withoutIndex), steps).map(([input, script]) => ({ ...input, script })),
  ({ edges, list, script }) => {
    const changeset = new EdgeChangeset<EdgeBase>();
    const look = (): unknown => [
      changeset.toArray(),
      changeset.isEmpty(),
      EDGE_TYPES.map((type) => changeset.getByType(type)),
      changeset.getNewEdges(),
      changeset.getForEdge('e0'),
      changeset.applyTo(edges),
    ];
    return play(bind(changeset, look), list as EdgeChange<EdgeBase>[], script);
  },
  ({ edges, list, script }) => {
    const changeset = new upstream.EdgeChangeset();
    const look = (): unknown => [
      changeset.toArray(),
      changeset.isEmpty(),
      EDGE_TYPES.map((type) => changeset.getByType(type)),
      changeset.getNewEdges(),
      changeset.getForEdge('e0'),
      changeset.applyTo(edges),
    ];
    return play(bind(changeset, look), list, script);
  },
);

function bind<Change>(changeset: Omit<Script<Change>, 'look'>, look: () => unknown): Script<Change> {
  return {
    look,
    add: (change) => {
      changeset.add(change);
    },
    remove: (change) => {
      changeset.remove(change);
    },
    removeForElement: (elementId) => {
      changeset.removeForElement(elementId);
    },
    clear: () => {
      changeset.clear();
    },
  };
}
