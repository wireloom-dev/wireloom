import type { Edge, EdgeChange, Node, NodeChange } from '@wireloom/kernel';
import type { Map as YMap } from 'yjs';
import { isShareable } from './check';
import { same } from './same';

/** Which list an element is in. */
export type Kind = 'node' | 'edge';

/** A node or an edge, whichever it is. */
export type FlowElement = Node | Edge;

/**
 * The fields of an element as they are shared: each by its name, and each key of `data` by itself as `data.<key>`. So
 * two people who write different keys of the same `data` do not overwrite each other, also when neither of them has
 * seen the first write of the other.
 */
export type Fields = Map<string, unknown>;

/** Names of fields. `data` stands for every key of `data`. `undefined` where it is about all fields. */
export type Names = ReadonlySet<string> | undefined;

/** The place of an element in its list. It is no field of the element. */
export const orderField = '$order';

/** What a node or an edge has only while somebody handles it, and the size the browser has found out. */
const passing: ReadonlySet<string> = new Set(['selected', 'dragging', 'resizing', 'measured']);
const notShared: ReadonlySet<string> = new Set([...passing, 'id', 'data', orderField]);

const inData = 'data.';
export const isInData = (name: string): boolean => name.startsWith(inData);
const dataKey = (name: string): string => name.slice(inData.length);

/** Whether a field is among the names. */
export const covers = (names: Names, name: string): boolean =>
  !names || names.has(name) || (isInData(name) && names.has('data'));

/**
 * The shared fields of an element of the flow.
 *
 * @param element - a node or an edge
 * @param names - only these fields
 */
export function fieldsOf(element: FlowElement, names?: Names): Fields {
  const fields: Fields = new Map();
  const add = (name: string, value: unknown): void => {
    if (value !== undefined && covers(names, name)) fields.set(name, value);
  };
  for (const [name, value] of Object.entries(element)) if (!notShared.has(name)) add(name, value);
  for (const [key, value] of Object.entries(element.data ?? {})) add(inData + key, value);
  return fields;
}

/**
 * The fields of an element of the document, as they are there.
 *
 * @param shared - the map of the element
 * @param names - only these fields
 */
export function fieldsIn(shared: YMap<unknown>, names?: Names): Fields {
  const fields: Fields = new Map();
  for (const name of names ?? shared.keys()) {
    const value = notShared.has(name) ? undefined : shared.get(name);
    if (value !== undefined) fields.set(name, value);
  }
  return fields;
}

/** Puts fields together to an element, or to a part of one. */
export function assemble(fields: Fields): Record<string, unknown> {
  const own: [string, unknown][] = [];
  const data: [string, unknown][] = [];
  for (const [name, value] of fields) {
    if (isInData(name)) data.push([dataKey(name), value]);
    else own.push([name, value]);
  }
  if (data.length > 0) own.push(['data', Object.fromEntries(data)]);
  return Object.fromEntries(own);
}

/** The names somebody has written that are fields, or the place of the element. The others are not looked at. */
export const readable = (names: Iterable<string>): Set<string> =>
  new Set([...names].filter((name) => name === orderField || !notShared.has(name)));

/** A whole element. */
export const elementOf = (kind: Kind, id: string, fields: Fields): FlowElement =>
  ({ id, ...(kind === 'node' && { data: {} }), ...assemble(fields) }) as FlowElement;

/**
 * The fields a change of the flow writes: `undefined` for all of them, an empty set when nothing of it is shared.
 *
 * @param change - any change but a `remove`
 */
export function namesIn(change: Exclude<NodeChange | EdgeChange, { type: 'remove' }>): Names {
  switch (change.type) {
    case 'select':
      return new Set();
    case 'position':
      return new Set(change.position ? ['position'] : []);
    case 'dimensions': {
      const { setAttributes } = change;
      return new Set(setAttributes === true ? ['width', 'height'] : setAttributes ? [setAttributes] : []);
    }
    case 'data':
      return new Set(change.replace ? ['data'] : Object.keys(change.data).map((key) => inData + key));
    case 'update':
      return new Set([...Object.keys(change.item), ...(change.unset ?? [])].filter((name) => !passing.has(name)));
    default:
      return undefined;
  }
}

/**
 * The changes that give an element of the flow the fields of the document, and nothing for what is so already. What
 * the element has and nobody can share, such as a function in its `data`, stays.
 *
 * @param element - the element of the flow
 * @param shared - its fields in the document
 * @param names - only these fields
 */
export function changesTo(element: FlowElement, shared: Fields, names?: Names): (NodeChange & EdgeChange)[] {
  const { id } = element;
  const now = fieldsOf(element, names);
  const item: Record<string, unknown> = {};
  const unset: string[] = [];
  const data: Record<string, unknown> = {};
  const gone: string[] = [];
  for (const name of new Set([...now.keys(), ...shared.keys()])) {
    const next = shared.get(name);
    if (same(next, now.get(name))) continue;
    const isGone = next === undefined;
    if (isGone && !isShareable(now.get(name))) continue;
    if (isInData(name)) {
      if (isGone) gone.push(dataKey(name));
      else data[dataKey(name)] = next;
    } else if (isGone) unset.push(name);
    else item[name] = next;
  }

  const changes: unknown[] = [];
  const { position, ...rest } = item;
  if (position) changes.push({ id, type: 'position', position });
  if (unset.length > 0) changes.push({ id, type: 'update', item: rest, unset });
  else if (Object.keys(rest).length > 0) changes.push({ id, type: 'update', item: rest });
  if (gone.length > 0) {
    const kept = Object.entries(element.data ?? {}).filter(([key]) => !gone.includes(key));
    const all = { ...Object.fromEntries(kept), ...data };
    // An edge without anything in its data has none: the document cannot tell the two apart.
    const isEmptied = 'source' in element && Object.keys(all).length === 0;
    changes.push(
      isEmptied ? { id, type: 'update', item: {}, unset: ['data'] } : { id, type: 'data', data: all, replace: true },
    );
  } else if (Object.keys(data).length > 0) changes.push({ id, type: 'data', data });
  return changes as (NodeChange & EdgeChange)[];
}
