import { applyEdgeChanges, applyNodeChanges, type Edge, type JsonValue, type Node } from '@wireloom/kernel';
import * as fc from 'fast-check';
import { Refused, toPointer } from './json';
import { applyPatch, type PatchOperation } from './json-patch';
import { StateViews, planState, toChanges } from './plan-state';

/*
 * Patching the document and applying the changes to the flow give the same.
 */

const names = ['a', 'b', 'c/d', 'e~f', '1'];
const id = fc.constantFrom(...names);
const scalar = fc.oneof(
  fc.integer({ min: -9, max: 9 }),
  fc.constantFrom('x', 'y', ''),
  fc.boolean(),
  fc.constant(null),
);
const json: fc.Arbitrary<JsonValue> = fc.oneof(
  scalar,
  fc.array(scalar, { maxLength: 3 }),
  fc.dictionary(fc.constantFrom('p', 'q'), scalar, { maxKeys: 2, noNullPrototype: true }),
);
const data = fc.dictionary(fc.constantFrom('label', 'p', 'a/b'), json, { maxKeys: 3, noNullPrototype: true });
const number = fc.integer({ min: -500, max: 500 });
const position = fc.record({ x: number, y: number }, { noNullPrototype: true });

const nodeFields = {
  position,
  data,
  width: number.map(Math.abs),
  hidden: fc.boolean(),
  ariaLabel: fc.constantFrom('A', 'B'),
};
const node = fc.record(nodeFields, { requiredKeys: ['position', 'data'], noNullPrototype: true });
const edge = fc.record(
  { source: id, target: id, data, animated: fc.boolean(), label: fc.constantFrom('L', 'M') },
  { requiredKeys: ['source', 'target', 'data'], noNullPrototype: true },
);

const list = <Item extends object>(item: fc.Arbitrary<Item>) =>
  fc
    .dictionary(id, item, { noNullPrototype: true })
    .map((items) => Object.entries(items).map(([key, each]) => ({ id: key, selected: false, ...each })));

const operation: fc.Arbitrary<PatchOperation> = fc.oneof(
  fc.record({ op: fc.constantFrom('add', 'replace'), path: id.map((key) => toPointer('nodes', key)), value: node }),
  fc.record({ op: fc.constantFrom('add', 'replace'), path: id.map((key) => toPointer('edges', key)), value: edge }),
  fc.record({
    op: fc.constant('remove'),
    path: fc.tuple(fc.constantFrom('nodes', 'edges'), id).map((at) => toPointer(...at)),
  }),
  fc.record({
    op: fc.constant('replace'),
    path: id.map((key) => toPointer('nodes', key, 'position', 'x')),
    value: number,
  }),
  fc.record({
    op: fc.constantFrom('add', 'replace'),
    path: fc
      .tuple(fc.constantFrom('nodes', 'edges'), id, fc.constantFrom('label', 'p', 'a/b'))
      .map(([kind, key, field]) => toPointer(kind, key, 'data', field)),
    value: json,
  }),
  fc.record({
    op: fc.constant('remove'),
    path: fc
      .tuple(id, fc.constantFrom('width', 'ariaLabel', 'hidden'))
      .map(([key, field]) => toPointer('nodes', key, field)),
  }),
  fc.record({
    op: fc.constantFrom('copy', 'move'),
    from: id.map((key) => toPointer('nodes', key, 'data')),
    path: id.map((key) => toPointer('nodes', key, 'data', 'p')),
  }),
);

const views = new StateViews(undefined);
const documentOf = (nodes: readonly Node[], edges: readonly Edge[]) => ({
  nodes: views.listOf('nodes', nodes),
  edges: views.listOf('edges', edges),
});

/** What the document means for the flow: ids are their names, a node has data, `selected` is the user's. */
function meaning(document: JsonValue): unknown {
  const { nodes, edges } = JSON.parse(
    JSON.stringify(document, (key, value: unknown) => (key === 'selected' || key === 'id' ? undefined : value)),
  ) as { nodes: Record<string, object>; edges: Record<string, object> };
  return {
    nodes: Object.fromEntries(Object.entries(nodes).map(([key, each]) => [key, { data: {}, ...each }])),
    // `null` is how the flow writes that an edge has no handle in particular.
    edges: Object.fromEntries(
      Object.entries(edges).map(([key, each]) => [
        key,
        Object.fromEntries(Object.entries(each).filter(([, value]) => value !== null)),
      ]),
    ),
  };
}

let applied = 0;

it('a patch of the document and its changes to the flow give the same', async () => {
  await fc.assert(
    fc.property(
      list(node),
      list(edge),
      fc.array(operation, { minLength: 1, maxLength: 6 }),
      (nodes, someEdges, patch) => {
        const edges = someEdges.filter(({ source, target }) =>
          [source, target].every((end) => nodes.some((n) => n.id === end)),
        );
        const seen = documentOf(nodes, edges);
        const elements = {
          nodes: new Map<string, Node>(nodes.map((each) => [each.id, each])),
          edges: new Map<string, Edge>(edges.map((each) => [each.id, each])),
        };
        let wanted: JsonValue;
        let plan;
        try {
          wanted = applyPatch(seen, patch);
          plan = planState(elements, seen, wanted);
        } catch (error) {
          // Nothing else is ever thrown, and nothing was changed.
          expect(error).toBeInstanceOf(Refused);
          expect(documentOf(nodes, edges)).toEqual(seen);
          return;
        }
        applied += 1;
        const { nodeChanges, edgeChanges } = toChanges(plan);
        const after = documentOf(
          applyNodeChanges<Node>(nodes, nodeChanges),
          applyEdgeChanges<Edge>(edges, edgeChanges),
        );
        expect(meaning(after)).toEqual(meaning(wanted));
      },
    ),
    { seed: 0x1f10, numRuns: 3000 },
  );
  // Otherwise the property would say nothing.
  expect(applied).toBeGreaterThan(300);
}, 30_000);
