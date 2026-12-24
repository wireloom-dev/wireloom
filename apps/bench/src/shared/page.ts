// What both applications have in common: the address, and what the buttons do to the arrays.
import { GRAPHS, VIEWS, createGraph, viewportOf, type GraphKind, type View } from './graph';

/** The buttons above the pane. The runner presses them with the mouse. */
export type Action = 'mount' | 'replace' | 'update' | 'select';

export interface PageOptions {
  size: number;
  graph: GraphKind;
  view: View;
  /** The name of the edge layer, for a library that has several. */
  edges: string;
}

function oneOf<T extends string>(values: readonly T[], value: string | null): T {
  const [first] = values;
  const found = values.find((candidate) => candidate === value) ?? first;
  if (found === undefined) throw new Error('No values');
  return found;
}

/** The options in the address of the page: `?size=1000&graph=grid&view=fit&edges=svg`. */
export function pageOptions(search: string): PageOptions {
  const query = new URLSearchParams(search);
  return {
    size: Number(query.get('size') ?? 100),
    graph: oneOf(GRAPHS, query.get('graph')),
    view: oneOf(VIEWS, query.get('view')),
    edges: query.get('edges') ?? 'svg',
  };
}

/** Two documents of the same shape without a common id, made before anything is measured, and the first viewport. */
export function createPage({ size, graph, view }: PageOptions) {
  const documents = [createGraph(graph, size, 'a'), createGraph(graph, size, 'b')] as const;
  return { documents, viewport: viewportOf(documents[0], view) };
}

/** The nodes with new data for one of them: another one each time. */
export function updateOne<N extends { data: Record<string, unknown> }>(nodes: N[], step: number): N[] {
  const target = step % nodes.length;
  return nodes.map((node, index) =>
    index === target ? { ...node, data: { ...node.data, label: `update ${String(step)}` } } : node,
  );
}

/** All of them selected, or none. */
export function selectAll<T extends { selected?: boolean | undefined }>(items: T[], selected: boolean): T[] {
  return items.map((item) => ({ ...item, selected }));
}
