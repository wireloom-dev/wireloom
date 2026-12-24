import { inject } from '@angular/core';
import {
  describeFlow,
  projectEdge,
  projectNode,
  rectToRendererRect,
  type JsonValue,
  type ProjectedElement,
} from '@wireloom/kernel';
import {
  EdgesState,
  FlowOptions,
  NodesState,
  SelectionState,
  ViewportState,
  type ElementsQuery,
  type FlowCommandInput,
  type FlowCommandResult,
  type SkippedElement,
} from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS } from './agent-tool-options';

/** How much a model gets when it does not ask for more: what the guidance for WebMCP allows for one result. */
const defaultLength = 1_500;
const defaultLimit = 20;
/** The brackets, the names of the lists and the cursor. */
const frameLength = 100;

type Kind = 'nodes' | 'edges';

/** A page of elements. `skipped` holds a cursor that is none. */
export type Page<Read extends Kind = Kind> = Pick<FlowCommandResult<'graph.find'>, Read | 'cursor'> & {
  skipped?: SkippedElement[];
};

type Entry = readonly [kind: Kind, type: string | undefined, view: ProjectedElement];

/** The diagram as text. Runs in the injection context of the flow. */
export function describeGraph(input: NonNullable<FlowCommandInput<'graph.describe'>> = {}): string {
  return describeFlow(
    {
      nodes: inject(NodesState).list(),
      edges: inject(EdgesState).list(),
      viewport: inject(ViewportState).viewport(),
    },
    {
      ...input,
      maxLength: input.maxLength ?? defaultLength,
      project: inject(AGENT_TOOL_OPTIONS).project,
      nodeOrigin: inject(FlowOptions).get('nodeOrigin')(),
    },
  );
}

/** Whether a text is somewhere in a value. The names of fields do not count. */
function contains(value: JsonValue | undefined, text: string): boolean {
  if (typeof value === 'object' && value !== null) return Object.values(value).some((part) => contains(part, text));
  return (typeof value === 'string' || typeof value === 'number') && String(value).toLowerCase().includes(text);
}

/**
 * A page of nodes, edges or both, the nodes first. The filters see what the projection leaves and nothing
 * else, so a search cannot find out what is hidden. Runs in the injection context of the flow.
 *
 * @param kinds - what to read
 * @param query - the filters and the page
 */
export function readElements<Read extends Kind>(kinds: readonly Read[], query?: ElementsQuery): Page<Read>;
export function readElements(kinds: readonly Kind[], query: ElementsQuery = {}): Partial<Page> {
  const { project } = inject(AGENT_TOOL_OPTIONS);
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const { ids, type, search, connectedTo, cursor = '0', limit = defaultLimit, maxLength = defaultLength } = query;
  const page: Partial<Page> = Object.fromEntries(kinds.map((kind) => [kind, []]));
  if (!/^\d{1,9}$/.test(cursor)) {
    page.skipped = [{ id: cursor, reason: 'This is not a cursor. Call again without it to start at the beginning.' }];
    return page;
  }

  function* entries(): Generator<Entry> {
    if (kinds.includes('nodes')) {
      // One by one: most calls end long before the last node.
      for (const node of nodes.list()) {
        const view = projectNode(node, project);
        // A node without a type has one all the same. One the projection hides stays hidden.
        yield [
          'nodes',
          (view['type'] as string | undefined) ?? (node.type === undefined ? 'default' : undefined),
          view,
        ];
      }
    }
    if (kinds.includes('edges')) {
      for (const edge of edges.list()) {
        const view = projectEdge(edge, project);
        yield [
          'edges',
          (view['type'] as string | undefined) ?? (edge.type === undefined ? 'default' : undefined),
          view,
        ];
      }
    }
  }

  const wanted = ids && new Set<unknown>(ids);
  const text = search?.toLowerCase();
  const neighbours = new Set<unknown>();
  if (connectedTo !== undefined && kinds.includes('nodes')) {
    for (const edge of edges.list()) {
      const { source, target } = projectEdge(edge, project);
      if (source === connectedTo) neighbours.add(target);
      if (target === connectedTo) neighbours.add(source);
    }
  }
  const matches = ([kind, ownType, view]: Entry): boolean =>
    (!wanted || wanted.has(view['id'])) &&
    (type === undefined || ownType === type) &&
    (connectedTo === undefined ||
      (kind === 'nodes'
        ? neighbours.has(view['id'])
        : view['source'] === connectedTo || view['target'] === connectedTo)) &&
    (text === undefined || [view['id'], view['label'], view['data']].some((part) => contains(part, text)));

  const start = Number(cursor);
  let index = 0;
  let count = 0;
  let room = maxLength - frameLength;
  for (const entry of entries()) {
    if (!matches(entry) || index++ < start) continue;
    const [kind, , view] = entry;
    let shown: object = view;
    let { length } = JSON.stringify(view);
    if (count === limit || (count > 0 && length > room)) {
      page.cursor = (index - 1).toString();
      break;
    }
    if (length > room) {
      shown = {
        ...(view['id'] !== undefined && { id: view['id'] }),
        omitted: `It has ${length.toString()} characters. Ask for it alone with a larger maxLength.`,
      };
      ({ length } = JSON.stringify(shown));
    }
    room -= length + 1;
    count += 1;
    page[kind]?.push(shown);
  }
  return page;
}

/** The ids of what is selected. */
export function readSelection(): FlowCommandResult<'selection.get'> {
  const { nodeIds, edgeIds } = inject(SelectionState);
  return { nodes: [...nodeIds()], edges: [...edgeIds()] };
}

/** The viewport and what the user sees of the diagram. */
export function readViewport(): FlowCommandResult<'viewport.get'> {
  const { viewport, size } = inject(ViewportState);
  const { x, y, zoom } = viewport();
  return { x, y, zoom, visible: rectToRendererRect({ x: 0, y: 0, ...size() }, [x, y, zoom]) };
}
