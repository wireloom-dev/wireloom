// The shared state is keyed by id: a JSON Pointer by array index would hit another node after any removal.
import type { FlowDoc, FlowEdge, FlowNode } from '../flow/store';

export interface SharedState {
  readonly nodes: Record<string, Omit<FlowNode, 'id'>>;
  readonly edges: Record<string, Omit<FlowEdge, 'id'>>;
}

const byId = <T extends { id: string }>(list: readonly T[]) =>
  Object.fromEntries(list.map(({ id, ...rest }) => [id, rest]));

export const toSharedState = (doc: FlowDoc): SharedState => ({
  nodes: byId(doc.nodes) as SharedState['nodes'],
  edges: byId(doc.edges) as SharedState['edges'],
});

/** The input of `graph.patch` that turns `current` into `next`. Values are not checked here: FlowTools does that. */
export function diffState(current: SharedState, next: unknown) {
  const change = {
    add: { nodes: [] as object[], edges: [] as object[] },
    update: { nodes: [] as object[], edges: [] as object[] },
    remove: { nodes: [] as string[], edges: [] as string[] },
  };
  if (!isObject(next) || Object.keys(next).some((key) => key !== 'nodes' && key !== 'edges')) {
    throw new Error('the state has the keys nodes and edges, keyed by id');
  }
  for (const kind of ['nodes', 'edges'] as const) {
    const before: Record<string, object> = current[kind];
    const after = next[kind];
    if (!isObject(after)) throw new Error(`${kind} is an object keyed by id`);
    for (const [id, entity] of Object.entries(after)) {
      if (!isObject(entity) || 'id' in entity) throw new Error(`${kind}/${id} is an object without an id of its own`);
      const old = before[id] as Record<string, unknown> | undefined;
      if (!old) {
        change.add[kind].push({ ...entity, id });
        continue;
      }
      if (Object.keys(old).some((key) => !(key in entity))) throw new Error(`${kind}/${id}: a field cannot be removed`);
      const fields = Object.entries(entity).filter(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key]),
      );
      if (fields.length) change.update[kind].push({ ...Object.fromEntries(fields), id });
    }
    change.remove[kind].push(...Object.keys(before).filter((id) => !Object.hasOwn(after, id)));
  }
  return change;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
