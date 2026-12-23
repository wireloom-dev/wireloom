import type { FlowDoc, FlowNode } from '../flow/store';

export interface DescribeOptions {
  readonly cursor?: number;
  readonly limit?: number;
  readonly type?: string;
  readonly search?: string;
  readonly around?: string;
  /** Hard ceiling on the text; the page shrinks to stay under it. */
  readonly maxChars?: number;
}

export interface Description {
  readonly text: string;
  readonly nextCursor?: number;
}

/** About 1.4K characters, inside Chrome's guidance of 1.5K per tool output. */
export const DEFAULT_LIMIT = 20;
export const DEFAULT_MAX_CHARS = 16_000;
const LABEL_CHARS = 60;

/** Deterministic, bounded, one entity per line. No value from the diagram can start a line of its own. */
export function describeFlow(doc: FlowDoc, options: DescribeOptions = {}): Description {
  const { cursor = 0, limit = DEFAULT_LIMIT, maxChars = DEFAULT_MAX_CHARS } = options;
  let matching = doc.nodes;
  if (options.type) matching = matching.filter((n) => (n.type ?? 'default') === options.type);
  if (options.search) {
    const needle = options.search.toLowerCase();
    matching = matching.filter((n) => `${n.id}\n${label(n) ?? ''}`.toLowerCase().includes(needle));
  }
  if (options.around) {
    const centre = options.around;
    const near = new Set([centre]);
    for (const e of doc.edges) {
      if (e.source === centre) near.add(e.target);
      if (e.target === centre) near.add(e.source);
    }
    matching = matching.filter((n) => near.has(n.id));
  }

  // Each edge is listed once, with its source; with a filter, only edges that start at a matching node.
  const bySource = new Map<string, FlowDoc['edges'][number][]>();
  for (const e of doc.edges) bySource.set(e.source, [...(bySource.get(e.source) ?? []), e]);

  const nodeLines: string[] = [];
  const edgeLines: string[] = [];
  let size = 200; // the header lines
  let next = cursor;
  for (const n of matching.slice(cursor, cursor + limit)) {
    const line = [id(n.id), id(n.type ?? 'default'), `${Math.round(n.position.x)},${Math.round(n.position.y)}`];
    const text = label(n);
    if (text !== undefined) line.push(quote(text));
    const own = (bySource.get(n.id) ?? []).map(
      (e) => `${id(e.id)} ${id(e.source)}>${id(e.target)}${e.label ? ` ${quote(e.label)}` : ''}`,
    );
    const added = [line.join(' '), ...own].reduce((sum, l) => sum + l.length + 1, 0);
    if (nodeLines.length && size + added > maxChars) break;
    size += added;
    nodeLines.push(line.join(' '));
    edgeLines.push(...own);
    next++;
  }

  const more = next < matching.length;
  const { x, y, zoom } = doc.viewport;
  const text = [
    `diagram: ${doc.nodes.length} nodes, ${doc.edges.length} edges; viewport ${x},${y} zoom ${zoom}`,
    `nodes ${nodeLines.length ? cursor + 1 : 0}-${next} of ${matching.length} (id type x,y label)`,
    ...nodeLines,
    `edges from these nodes: ${edgeLines.length} (id source>target label)`,
    ...edgeLines,
    ...(more ? [`more: call again with cursor ${next}`] : []),
  ].join('\n');
  return { text, ...(more ? { nextCursor: next } : {}) };
}

const label = (n: FlowNode) => (typeof n.data['label'] === 'string' ? (n.data['label'] as string) : undefined);
const quote = (text: string) =>
  JSON.stringify(text.length > LABEL_CHARS ? `${text.slice(0, LABEL_CHARS)}…` : text).replace(
    /[\u2028\u2029\u0085]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
const id = (value: string) => (/^[A-Za-z0-9_.-]{1,40}$/.test(value) ? value : quote(value));
