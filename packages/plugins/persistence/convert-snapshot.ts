import { arrayOf, modelSchemas, validateInput, type Edge, type JsonSchema, type Node } from '@wireloom/kernel';
import type { FlowDocument } from '@wireloom/primitives';
import { PersistenceError, type PersistenceErrorCode } from './persistence-error';
import type { FlowSnapshot, SnapshotMigrations, StoredDocument } from './snapshot';

const type = 'wireloom/flow';
const format = 1;

/** Far more than a browser can show, and an end for what never ends. */
const limits = { maxDepth: 100, maxItems: 20_000_000, maxStringLength: 100_000_000, maxIssues: 1 };

/** Fields that say what somebody was doing with an element, and nothing about the diagram. */
const passing: ReadonlySet<string> = new Set(['selected', 'dragging', 'resizing']);

/** Fields the library does not know are kept: they were in the flow, so they belong to the application. */
const documentOf = (node: JsonSchema, edge: JsonSchema): JsonSchema => ({
  type: 'object',
  properties: {
    nodes: arrayOf({ ...node, additionalProperties: true }),
    edges: arrayOf({ ...edge, additionalProperties: true }),
    viewport: modelSchemas.Viewport,
  },
  required: ['nodes', 'edges', 'viewport'],
});

const current = documentOf(modelSchemas.Node, modelSchemas.Edge);
/** Before the migrations only the outline is known. */
const older = documentOf({ type: 'object' }, { type: 'object' });

/** Checks a document and returns a copy that is plain data. */
function check(schema: JsonSchema, value: unknown, code: PersistenceErrorCode, what: string): StoredDocument {
  const checked = validateInput(schema, value, limits);
  if (checked.ok) return checked.value as StoredDocument;
  const [issue] = checked.issues;
  throw new PersistenceError(code, `${what}: ${issue ? `${issue.path} ${issue.message}` : 'it is not in order'}.`);
}

const withoutPassing = <Element extends object>(element: Element): Element =>
  Object.fromEntries(Object.entries(element).filter(([name]) => !passing.has(name))) as Element;

/** Two elements with one id, or a node that is inside of itself, which no flow can show. */
function findKnot({ nodes, edges }: FlowDocument): string | undefined {
  const parents = new Map(nodes.map(({ id, parentId }) => [id, parentId]));
  if (parents.size < nodes.length) return 'two nodes have the same id';
  if (new Set(edges.map(({ id }) => id)).size < edges.length) return 'two edges have the same id';
  const fine = new Set<string>();
  for (const { id } of nodes) {
    const path = new Set<string>();
    for (let at: string | undefined = id; at !== undefined && !fine.has(at); at = parents.get(at)) {
      if (path.has(at)) return `the node "${at}" is inside of itself`;
      path.add(at);
    }
    for (const passed of path) fine.add(passed);
  }
  return undefined;
}

/**
 * Makes a snapshot of a document, for a storage of your own. `wlPersistence` does it for you.
 *
 * @param document - from `toObject()` of the flow
 * @param version - the version of the data of your application
 * @returns plain data that shares nothing with the flow
 * @throws PersistenceError when something in it cannot be stored
 */
export function toSnapshot({ nodes, edges, viewport }: FlowDocument, version = 1): FlowSnapshot {
  const document = { nodes: nodes.map(withoutPassing), edges: edges.map(withoutPassing), viewport };
  const checked = check(current, document, 'data', 'The diagram cannot be stored');
  return { type, format, version, ...(checked as unknown as FlowDocument) };
}

/**
 * Reads a snapshot. It may come from anywhere: everything the library reads is checked, and nothing is returned
 * unless all of it is in order. What is in `data` and in fields of your own is for you to check.
 *
 * @param value - a snapshot, or anything else
 * @param version - the version your application has now
 * @param migrations - how to get there from older ones
 * @throws PersistenceError when it is not in order, from a newer version, or a migration does not work
 */
export function fromSnapshot(value: unknown, version = 1, migrations: SnapshotMigrations = {}): FlowDocument {
  const found = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<string, unknown>>;
  if (found['type'] !== type) throw new PersistenceError('invalid', 'What is stored is not a snapshot of a flow.');
  const [itsFormat, itsVersion] = [found['format'], found['version']];
  if (!Number.isSafeInteger(itsFormat) || !Number.isSafeInteger(itsVersion)) {
    throw new PersistenceError('invalid', 'What is stored has no version.');
  }
  if ((itsFormat as number) > format) {
    throw new PersistenceError('newer', `The snapshot has the format ${String(itsFormat)}, of a newer Wireloom.`);
  }
  if ((itsVersion as number) > version) {
    const versions = `${String(itsVersion)}, and this application knows ${String(version)}`;
    throw new PersistenceError('newer', `The snapshot has the version ${versions}.`);
  }

  const { nodes, edges, viewport } = found;
  let document = check(older, { nodes, edges, viewport }, 'invalid', 'The snapshot is not in order');
  for (let from = itsVersion as number; from < version; from += 1) {
    const migrate = Object.hasOwn(migrations, from) ? migrations[from] : undefined;
    if (!migrate) throw new PersistenceError('migration', `There is no migration from version ${String(from)}.`);
    try {
      document = migrate(document);
    } catch (cause) {
      throw new PersistenceError('migration', `The migration from version ${String(from)} has thrown.`, cause);
    }
  }
  const {
    nodes: newNodes,
    edges: newEdges,
    viewport: newViewport,
  } = check(current, document, 'invalid', 'The snapshot is not in order');
  const result = {
    nodes: newNodes as unknown as Node[],
    edges: newEdges as unknown as Edge[],
    viewport: newViewport,
  };
  const knot = findKnot(result);
  if (knot !== undefined) throw new PersistenceError('invalid', `The snapshot is not in order: ${knot}.`);
  return result;
}
