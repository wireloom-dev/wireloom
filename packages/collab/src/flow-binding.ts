import type {
  Edge,
  EdgeChange,
  FlowToolIssue,
  Node,
  NodeChange,
  Transaction,
  TransactionChanges,
} from '@wireloom/kernel';
import type { FlowRuntime, Unregister } from '@wireloom/primitives';
import { Map as YMap, findRootTypeKey, type Transaction as YTransaction, type YEvent } from 'yjs';
import { check, fieldAt } from './check';
import {
  assemble,
  changesTo,
  covers,
  elementOf,
  fieldsIn,
  fieldsOf,
  isInData,
  namesIn,
  orderField,
  readable,
  type Fields,
  type FlowElement,
  type Kind,
  type Names,
} from './fields';
import { byPlace, place, type Placed } from './order';
import { same } from './same';
import { seedId } from './seed-id';
import { visibleOf, type Hung } from './visible';

const kinds: readonly Kind[] = ['node', 'edge'];
const kindOf: Readonly<Partial<Record<string, Kind>>> = { 'n:': 'node', 'e:': 'edge' };

/** The version of the shape of the document. */
const format = 1;
const formatKey = 'format';
/** Without these an element is none, so nobody takes them away. */
const needed: ReadonlySet<string> = new Set(['position', 'source', 'target']);
/** The fields that say what an element is hung on. */
const hangs: Readonly<Record<Kind, readonly string[]>> = { node: ['parentId'], edge: ['source', 'target'] };
const remote = { origin: 'remote', label: 'collab' } as const;

/** What is known of an element of the document that is in order. */
interface Entry extends Hung {
  /** Its place. `undefined` for a moment, when it has just come in. */
  readonly order: number | undefined;
}

/** What of an element is to be sent. */
interface Unsent {
  /** As it was after the last change: nobody changes the object of an element. `undefined` when it was removed. */
  readonly element: FlowElement | undefined;
  readonly names: Names;
}

/** What is known of a new or changed element of the document. */
interface Read {
  readonly fields: Fields;
  readonly names: Names;
}

/** Something about changed elements, by their ids. */
type Changed<Value> = Readonly<Record<Kind, Map<string, Value>>>;

const noChanges = <Value>(): Changed<Value> => ({ node: new Map(), edge: new Map() });

/** The nodes or the edges, on both sides. */
class Side {
  /** What is in the document and in order. */
  readonly entries = new Map<string, Entry>();
  /** What of it the flow has been given. */
  readonly shown = new Set<string>();
  readonly unsent = new Map<string, Unsent>();
  /** Elements that lack something which is still on its way. */
  readonly waiting = new Set<string>();
  /** Whether elements have come in or changed their places since something was sent. */
  isReordered = false;

  constructor(readonly kind: Kind) {}

  key(id: string): string {
    return `${this.kind === 'node' ? 'n' : 'e'}:${id}`;
  }
  touches(names: Names): boolean {
    return !names || hangs[this.kind].some((name) => names.has(name));
  }
  /** What an element of the document is hung on. */
  on(shared: YMap<unknown>): string[] {
    return hangs[this.kind].flatMap((name) => {
      const id = shared.get(name);
      // A node with an empty `parentId` has no parent.
      return typeof id === 'string' && (id !== '' || this.kind === 'edge') ? [id] : [];
    });
  }
}

const orderIn = (shared: YMap<unknown>): number => {
  const order = shared.get(orderField);
  return Number.isFinite(order) ? (order as number) : 0;
};

/**
 * Keeps a flow and a map of a Yjs document the same.
 *
 * Each node is a map of its fields under `n:<id>`, each edge one under `e:<id>`. All of them are in one map, because
 * two people who both make a map `nodes` in an empty document would lose one of the two.
 */
export class FlowBinding {
  private readonly sides: Readonly<Record<Kind, Side>> = { node: new Side('node'), edge: new Side('edge') };
  private loose: ReadonlySet<string> = new Set();
  private cancelFrame: Unregister | undefined;
  private isRunning = false;
  private isApplying = false;

  /**
   * @param map - where the diagram is in the document
   * @param runtime - the flow
   * @param failed - receives an error of the application, thrown while it was told of a remote change
   */
  constructor(
    private readonly map: YMap<unknown>,
    private readonly runtime: FlowRuntime,
    private readonly failed: (error: unknown) => void,
  ) {}

  /**
   * Shows the document in the flow, and follows both from here on.
   *
   * @param seed - whether an empty document gets what is in the flow
   */
  start(seed: boolean): void {
    const { doc } = this.map;
    if (!doc) {
      this.report('The map of wlCollab is in no document. Take it from the document with getMap().');
      return;
    }
    if (this.isNewer()) return;
    this.isRunning = true;
    this.arrive();
    const isEmpty = !this.map.has(formatKey) && ![...this.map.keys()].some((key) => kindOf[key.slice(0, 2)]);
    if (isEmpty && seed) this.seed();

    // The document wins: what the flow has besides goes.
    for (const kind of kinds) for (const { id } of this.list(kind)) this.sides[kind].shown.add(id);
    this.map.observeDeep(this.receive);
    const all = noChanges<Names>();
    for (const key of this.map.keys()) {
      const kind = kindOf[key.slice(0, 2)];
      if (kind) all[kind].set(key.slice(2), undefined);
    }
    this.take(all, true);
  }

  /** Follows neither of them any more. What waits for the next frame is sent. */
  stop(): void {
    if (!this.isRunning) return;
    this.send();
    this.end();
  }

  private end(): void {
    this.cancelFrame?.();
    this.isRunning = false;
    this.map.unobserveDeep(this.receive);
  }

  /**
   * Hears of a transaction of the flow.
   *
   * @param transaction - a committed one, or a step of one that runs
   * @param isStep - whether more of it will come. It is sent with the next frame
   */
  hear({ meta, nodeChanges, edgeChanges, nodeOrder, edgeOrder }: Transaction, isStep: boolean): void {
    // The sizes the browser has found out: every browser does it by itself, and lets parents grow with them.
    if (!this.isRunning || meta.origin === 'remote' || meta.label === 'measure') return;
    this.collect('node', nodeChanges, nodeOrder !== undefined);
    this.collect('edge', edgeChanges, edgeOrder !== undefined);
    if (!isStep) this.flush();
    else if (this.hasUnsent()) {
      this.cancelFrame ??= this.runtime.clock.frame(() => {
        this.flush();
      }, this);
    }
  }

  /** Sends whatever differs from the document, for changes that were no transactions of the flow. */
  publish(): void {
    // A controlled application publishes in `(nodeChanges)`, and hears of the edges of a remote change only after
    // that. They are not deleted, they are not there yet.
    if (!this.isRunning || this.isApplying) return;
    this.arrive();
    for (const kind of kinds) {
      const side = this.sides[kind];
      const elements = this.list(kind);
      const ids = new Set(elements.map(({ id }) => id));
      for (const element of elements) side.unsent.set(element.id, { element, names: undefined });
      for (const id of side.shown) if (!ids.has(id)) side.unsent.set(id, { element: undefined, names: undefined });
      side.isReordered = true;
    }
    this.flush();
  }

  // From the flow to the document

  private collect(kind: Kind, changes: readonly (NodeChange | EdgeChange)[], isReordered: boolean): void {
    const side = this.sides[kind];
    side.isReordered ||= isReordered;
    const written = new Map<string, Names>();
    const removed = new Set<string>();
    for (const change of changes) {
      if (change.type === 'remove') removed.add(change.id);
      else written.set(change.id, union(written, change.id, namesIn(change)));
    }
    const now = this.current(kind, new Set([...removed, ...written.keys()]));
    for (const id of removed) {
      if (!now.has(id)) side.unsent.set(id, { element: undefined, names: undefined });
      else written.set(id, undefined);
    }
    for (const [id, names] of written) {
      const element = now.get(id);
      if (!element || names?.size === 0) continue;
      const before = side.unsent.get(id);
      const all = before && (!before.element || !before.names) ? undefined : names;
      side.unsent.set(id, { element, names: before?.names && all ? new Set([...before.names, ...all]) : all });
    }
  }

  private hasUnsent(): boolean {
    return kinds.some((kind) => this.sides[kind].unsent.size > 0 || this.sides[kind].isReordered);
  }

  private flush(): void {
    if (!this.hasUnsent()) return;
    // A node that has come back brings what others have hung on it.
    if (this.send()) this.settle(noChanges(), true);
  }

  /**
   * Writes what is not sent yet into the document, in one transaction.
   *
   * @param isSeed - whether it fills an empty document
   * @returns whether elements came, went, or were hung on others
   */
  private send(isSeed = false): boolean {
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    const { doc } = this.map;
    if (!doc || !this.hasUnsent()) return false;
    this.addWhatIsMissing();
    const { node, edge } = this.sides;
    const writes = { node: this.checked(node), edge: this.checked(edge) };
    let isStructural = false;
    const own = doc.clientID;
    doc.transact(() => {
      // Put back before anybody hears of the transaction.
      if (isSeed) doc.clientID = this.seedId(writes);
      try {
        if (!this.map.has(formatKey)) this.map.set(formatKey, format);
        for (const side of [node, edge]) isStructural = this.write(side, writes[side.kind]) || isStructural;
      } finally {
        doc.clientID = own;
      }
    }, this);
    return isStructural;
  }

  /**
   * What is sent may hang on a node the document does not have, because the application has put it into its own array.
   * It is sent as well: without it nobody would see the edge.
   */
  private addWhatIsMissing(): void {
    const { node, edge } = this.sides;
    const add = (element: FlowElement | undefined, side: Side): void => {
      for (const id of element ? fieldsOf(element, new Set(hangs[side.kind])).values() : []) {
        if (typeof id !== 'string' || node.entries.has(id) || node.unsent.has(id)) continue;
        const missing = this.current('node', new Set([id])).get(id);
        if (!missing) continue;
        node.unsent.set(id, { element: missing, names: undefined });
        node.isReordered = true;
      }
    };
    for (const { element, names } of edge.unsent.values()) if (edge.touches(names)) add(element, edge);
    // The loop goes on to what it adds.
    for (const { element, names } of node.unsent.values()) if (node.touches(names)) add(element, node);
  }

  /** The fields that are sent, without what cannot be shared. */
  private checked(side: Side): Map<string, Read> {
    const { kind } = side;
    const result = new Map<string, Read>();
    const problems: string[] = [];
    const parts = [...side.unsent].flatMap(([id, { element, names }]) => {
      // Something that is not in the document yet is sent as a whole.
      const own = side.entries.has(id) ? names : undefined;
      return element ? [{ id, names: own, fields: fieldsOf(element, own) }] : [];
    });
    for (const isWhole of [true, false]) {
      const group = parts.filter(({ names }) => (names === undefined) === isWhole);
      const fields = isWhole ? undefined : fieldNames(group.flatMap(({ names }) => [...(names ?? [])]));
      const partOf = ({ id, fields: own }: (typeof group)[number]): unknown =>
        isWhole ? elementOf(kind, id, own) : assemble(own);
      const first = check(kind, group.map(partOf), fields, isWhole);
      for (const [index, issues] of first.problems) {
        const part = group[index];
        for (const issue of issues) part?.fields.delete(fieldAt(issue));
        problems.push(describe(kind, part?.id, issues));
      }
      const again = first.problems.size > 0 ? check(kind, group.map(partOf), fields, isWhole) : first;
      for (const [index, { id, names }] of group.entries()) {
        const value = again.values[index];
        if (value) result.set(id, { names, fields: fieldsOf(value as FlowElement) });
      }
    }
    if (problems.length > 0) this.report(`Others do not get this, because it cannot be shared: ${listed(problems)}`);
    return result;
  }

  private write(side: Side, writes: ReadonlyMap<string, Read>): boolean {
    const { map } = this;
    let isStructural = false;
    for (const [id, { element }] of side.unsent) {
      if (element) continue;
      isStructural = true;
      side.entries.delete(id);
      side.shown.delete(id);
      if (map.has(side.key(id))) map.delete(side.key(id));
    }
    for (const [id, { names, fields }] of writes) {
      const found = map.get(side.key(id));
      const shared = found instanceof YMap ? (found as YMap<unknown>) : new YMap<unknown>();
      if (shared !== found) map.set(side.key(id), shared);
      const known = side.entries.get(id);
      for (const [name, value] of fields) if (!same(shared.get(name), value)) shared.set(name, value);
      for (const name of [...shared.keys()]) {
        if (name !== orderField && !needed.has(name) && covers(names, name) && !fields.has(name)) shared.delete(name);
      }
      // It may have been hidden, until somebody has added one with the same id.
      isStructural ||= !side.shown.has(id);
      side.shown.add(id);
      if (known && !side.touches(names)) continue;
      const on = side.on(shared);
      if (known && same(known.on, on)) continue;
      isStructural = true;
      side.isReordered ||= !known;
      side.entries.set(id, { on, order: known?.order });
    }
    side.unsent.clear();
    if (!side.isReordered) return isStructural;

    side.isReordered = false;
    const ids = this.list(side.kind).flatMap(({ id }) => (side.entries.has(id) ? [id] : []));
    for (const [id, order] of place(ids, (each) => side.entries.get(each)?.order)) {
      const entry = side.entries.get(id);
      const shared = map.get(side.key(id));
      if (!entry || !(shared instanceof YMap)) continue;
      side.entries.set(id, { ...entry, order });
      shared.set(orderField, order);
    }
    return true;
  }

  /**
   * Fills an empty document. Two clients that do it with the same diagram at the same time write the very same: under
   * an id made of what they write and where, so that Yjs takes it for one write when it comes from both.
   */
  private seed(): void {
    for (const kind of kinds) {
      const side = this.sides[kind];
      for (const element of this.list(kind)) side.unsent.set(element.id, { element, names: undefined });
      side.isReordered = side.unsent.size > 0;
    }
    this.send(true);
  }

  private seedId(writes: Readonly<Record<Kind, ReadonlyMap<string, Read>>>): number {
    // The map belongs to it: a document with two diagrams that begin the same is filled in any order.
    const item = this.map._item;
    const place = item ? [item.id.client, item.id.clock] : findRootTypeKey(this.map);
    const content = kinds.map((kind) => [...writes[kind]].map(([id, { fields }]) => [id, ...fields]));
    return seedId([place, content]);
  }

  // From the document to the flow

  private readonly receive = (events: readonly YEvent<YMap<unknown>>[], { origin }: YTransaction): void => {
    if (origin === this) return;
    const dirty = noChanges<Names>();
    const mark = (key: string, names: Names): void => {
      const kind = kindOf[key.slice(0, 2)];
      if (kind) dirty[kind].set(key.slice(2), union(dirty[kind], key.slice(2), names));
    };
    for (const event of events) {
      const [key, field] = event.path;
      const { keysChanged } = event as { keysChanged?: ReadonlySet<string> };
      if (key === undefined) for (const changed of keysChanged ?? []) mark(changed, undefined);
      else mark(String(key), readable(field === undefined ? (keysChanged ?? []) : [String(field)]));
    }
    if (!this.isIncomplete()) {
      for (const kind of kinds) {
        const { waiting } = this.sides[kind];
        for (const id of waiting) dirty[kind].set(id, undefined);
        waiting.clear();
      }
    }
    if (this.isNewer()) {
      this.end();
      return;
    }
    try {
      this.take(dirty, false);
    } catch (error) {
      // One of the application, from an interceptor or a handler. The document and its provider go on.
      this.failed(error);
    }
  };

  /**
   * Whether an update has come before one it follows. What it replaces is deleted already then, and the new value is
   * not there yet. An element that lacks something for that reason stays as it was.
   */
  private isIncomplete(): boolean {
    return Boolean(this.map.doc?.store.pendingStructs);
  }

  private isNewer(): boolean {
    const found = this.map.get(formatKey) ?? format;
    if (typeof found === 'number' && found <= format) return false;
    this.report('The document comes from a newer version of Wireloom. This flow does not take part.');
    return true;
  }

  /** Reads what has changed in the document, and shows it. */
  private take(dirty: Changed<Names>, isFirst: boolean): void {
    let isStructural = isFirst;
    const isIncomplete = this.isIncomplete();
    const read = noChanges<Read>();
    const problems: string[] = [];
    for (const kind of kinds) {
      const side = this.sides[kind];
      const parts = [...dirty[kind]].flatMap(([id, names]) => {
        const shared = this.map.get(side.key(id));
        if (shared instanceof YMap) {
          return [{ id, names: side.entries.has(id) ? names : undefined, shared: shared as YMap<unknown> }];
        }
        if (shared !== undefined) problems.push(`the ${kind} "${id}" is no map`);
        isStructural = side.entries.delete(id) || isStructural;
        return [];
      });
      for (const isWhole of [true, false]) {
        const group = parts.filter(({ names }) => (names === undefined) === isWhole);
        const written = isWhole ? undefined : new Set(group.flatMap(({ names }) => [...(names ?? [])]));
        const fields = written && fieldNames([...written]);
        const elements = group.map(({ id, shared }) => {
          const own = fieldsIn(shared, written);
          return isWhole
            ? elementOf(kind, id, own)
            : { ...(fields?.includes('data') && { data: {} }), ...assemble(own) };
        });
        const { values, problems: found } = check(kind, elements, fields);
        for (const [index, { id, names, shared }] of group.entries()) {
          const value = id === '' ? undefined : values[index];
          const known = side.entries.get(id);
          if (!value && isIncomplete) {
            side.waiting.add(id);
            continue;
          }
          if (!value) {
            problems.push(describe(kind, id, found.get(index)));
            isStructural = side.entries.delete(id) || isStructural;
            continue;
          }
          const all = fieldsOf(value as FlowElement);
          read[kind].set(id, { names: written && names, fields: all });
          // It may be hidden, or the application has refused it. It gets another chance.
          isStructural ||= !side.shown.has(id);
          const on = side.on(shared);
          const order = known && isIncomplete && !shared.has(orderField) ? known.order : orderIn(shared);
          if (known && known.order === order && same(known.on, on)) continue;
          side.entries.set(id, { on, order });
          isStructural = true;
        }
      }
    }
    if (problems.length > 0) this.report(`Left out, because it is not in order in the document: ${listed(problems)}`);
    this.settle(read, isStructural);
  }

  /** One element of the document that is in order. */
  private readOne(side: Side, id: string): Fields {
    const { kind } = side;
    const shared = this.map.get(side.key(id));
    const fields = shared instanceof YMap ? fieldsIn(shared as YMap<unknown>) : new Map<string, unknown>();
    const [value] = check(kind, [elementOf(kind, id, fields)]).values;
    return value ? fieldsOf(value as FlowElement) : new Map<string, unknown>();
  }

  /**
   * Makes the flow what the document says.
   *
   * @param read - the elements that have changed
   * @param isStructural - whether elements came, went, were hung on others or have another place
   */
  private settle(read: Changed<Read>, isStructural: boolean): void {
    // It has to show what it was told last. Every other flow does already.
    if (this.runtime.options.get('controlled')()) this.arrive();
    const changes = { node: [] as NodeChange[], edge: [] as EdgeChange[] };
    const orders: { nodeOrder?: string[]; edgeOrder?: string[] } = {};
    const { node, edge } = this.sides;
    const visible = isStructural ? visibleOf(node.entries, edge.entries) : undefined;
    if (visible) {
      for (const id of new Set([...this.loose, ...visible.loose])) {
        if (this.loose.has(id) === visible.loose.has(id) || !node.entries.has(id)) continue;
        read.node.set(id, { names: undefined, fields: this.readOne(node, id) });
      }
      this.loose = visible.loose;
    }
    for (const kind of kinds) {
      const side = this.sides[kind];
      const own = changes[kind] as (NodeChange | EdgeChange)[];
      const wanted = visible?.[kind === 'node' ? 'nodes' : 'edges'];
      const added = wanted ? [...wanted].filter((id) => !side.shown.has(id)) : [];
      const now = this.current(kind, new Set([...read[kind].keys(), ...added]), wanted !== undefined);
      if (wanted) {
        for (const id of side.shown) {
          if (wanted.has(id)) continue;
          side.shown.delete(id);
          // Whoever drags it has not sent the last step. Sent now, it would bring the element back.
          side.unsent.delete(id);
          if (now.delete(id)) own.push({ id, type: 'remove' });
        }
      }
      const isNew = new Set(added);
      for (const id of new Set([...added, ...read[kind].keys()])) {
        if (!isNew.has(id) && !side.shown.has(id)) continue;
        side.shown.add(id);
        const element = now.get(id);
        const known = read[kind].get(id);
        const { fields, names } =
          known && (!known.names || (element && !isNew.has(id)))
            ? known
            : { fields: this.readOne(side, id), names: undefined };
        if (kind === 'node' && this.loose.has(id)) {
          fields.delete('parentId');
          if (fields.get('extent') === 'parent') fields.delete('extent');
        }
        if (element) own.push(...changesTo(element, only(fields, names), names));
        else own.push({ id, type: 'add', item: elementOf(kind, id, fields) } as NodeChange & EdgeChange);
      }
      if (wanted) {
        const order = [...wanted]
          .map((id): Placed => [id, side.entries.get(id)?.order ?? 0])
          .sort(byPlace)
          .map(([id]) => id);
        const after = [...now.keys(), ...added.filter((id) => !now.has(id))].filter((id) => wanted.has(id));
        if (after.some((id, index) => id !== order[index])) orders[`${kind}Order`] = order;
      }
    }
    this.apply({ nodeChanges: changes.node, edgeChanges: changes.edge, ...orders });
  }

  private apply(changes: TransactionChanges): void {
    const { nodeChanges, edgeChanges, nodeOrder, edgeOrder } = changes;
    if (nodeChanges.length + edgeChanges.length === 0 && !nodeOrder && !edgeOrder) return;
    const { transactions } = this.runtime;
    // A handler of the application may write something in answer, which comes through here as well.
    const before = this.isApplying;
    this.isApplying = true;
    try {
      if (transactions.openMeta()) {
        // Somebody applies an update in the middle of a transaction of the flow, whose origin this must not get.
        const live = transactions.begin(remote);
        live.update(changes);
        live.commit();
      } else transactions.commit(changes, remote);
    } finally {
      this.isApplying = before;
      this.forgetRefused('node', nodeChanges);
      this.forgetRefused('edge', edgeChanges);
    }
  }

  /** What an interceptor has not let in is not shown. Else `publish()` would take it for deleted here. */
  private forgetRefused(kind: Kind, changes: readonly (NodeChange | EdgeChange)[]): void {
    const added = changes.flatMap((change) => (change.type === 'add' ? [change.item.id] : []));
    // Whether a controlled application takes it is not known yet.
    if (added.length === 0 || this.runtime.options.get('controlled')()) return;
    const now = this.current(kind, new Set(added));
    for (const id of added) if (!now.has(id)) this.sides[kind].shown.delete(id);
  }

  /** Lets in what the application has written to its arrays and not rendered yet. */
  private arrive(): void {
    this.runtime.transactions.transact(() => undefined);
  }

  private list(kind: Kind): readonly FlowElement[] {
    return kind === 'node' ? this.runtime.nodes.list() : this.runtime.edges.list();
  }

  /**
   * Elements of the flow by id.
   *
   * @param ids - which ones
   * @param isAll - all of them, in their order
   */
  private current(kind: Kind, ids: ReadonlySet<string>, isAll = false): Map<string, Node | Edge> {
    if (isAll) return new Map(this.list(kind).map((element) => [element.id, element]));
    const found = new Map<string, FlowElement>();
    if (ids.size === 0) return found;
    if (kind === 'node') {
      for (const id of ids) {
        const element = this.runtime.nodes.node(id);
        if (element) found.set(id, element);
      }
      return found;
    }
    // Not `edge(id)`: it has the default options filled in, which nobody has written.
    for (const element of this.runtime.edges.list()) if (ids.has(element.id)) found.set(element.id, element);
    return found;
  }

  private report(message: string): void {
    this.runtime.diagnostics.report('collab', message);
  }
}

/** The names of an element with more names. */
function union(written: ReadonlyMap<string, Names>, id: string, names: Names): Names {
  if (!written.has(id)) return names;
  const before = written.get(id);
  return before && names && new Set([...before, ...names]);
}

/** The fields of an element behind shared names. */
const fieldNames = (names: readonly string[]): string[] => [
  ...new Set(names.map((name) => (isInData(name) ? 'data' : name))),
];

const only = (fields: Fields, names: Names): Fields =>
  names ? new Map([...fields].filter(([name]) => covers(names, name))) : fields;

const describe = (kind: Kind, id: string | undefined, issues: readonly FlowToolIssue[] = []): string => {
  const [{ path, message } = { path: '', message: 'has no id' }] = issues;
  return `${kind} "${id ?? ''}" ${path} ${message}`;
};

/** A few of them: a broken document can have thousands. */
const listed = (problems: readonly string[]): string => {
  const rest = problems.length - 3;
  return `${problems.slice(0, 3).join('; ')}${rest > 0 ? `; and ${String(rest)} more` : ''}.`;
};
