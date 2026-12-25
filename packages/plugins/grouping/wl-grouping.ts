import {
  DestroyRef,
  Directive,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
  untracked,
} from '@angular/core';
import {
  applyEdgeChanges,
  applyNodeChanges,
  arrayOf,
  getElementsToRemove,
  orderElements,
  type Dimensions,
  type Edge,
  type JsonSchema,
  type Node,
  type TransactionChanges,
  type TransactionMeta,
} from '@wireloom/kernel';
import { ID_FACTORY, injectFlowRuntime, type FlowElements } from '@wireloom/primitives';
import type { CollapseOptions, CreateGroupOptions, FlowGrouping, GroupTargets } from './flow-grouping';
import { changesBetween, parentsFirst, type Graph } from './graph';
import { Groupings } from './groupings';
import { collapseNode, createGroup, dissolveGroup, dropNodes, expandNode, membersOf } from './groups';
import { isMarked, nodeMark, trueEnd } from './marks';
import type { PlacementOptions } from './placement';
import { settle } from './settle';
import { droppedNodes, touchesGroups } from './touches';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** Makes nodes the children of a new group. The id of the group, `null` when there was nothing to group. */
    'group.create': { input: CreateGroupOptions | undefined; result: string | null };
    /** Removes groups and keeps their children. The ids of the groups that are gone. */
    'group.dissolve': { input: GroupTargets | undefined; result: string[] };
    /** Collapses nodes. The ids of the ones that were collapsed. */
    'group.collapse': { input: CollapseOptions | undefined; result: string[] };
    /** Expands nodes. The ids of the ones that were expanded. */
    'group.expand': { input: GroupTargets | undefined; result: string[] };
  }
}

/** The gestures that move nodes with a pointer. */
const drags: ReadonlySet<string | undefined> = new Set(['node-drag', 'selection-drag']);

const ids = arrayOf({ type: 'string' });
const targets = (description: string): JsonSchema => ({
  ...ids,
  description: `${description} The selected ones by default.`,
});
const inputOf = (properties: Readonly<Record<string, JsonSchema>>): JsonSchema => ({
  type: 'object',
  properties,
  additionalProperties: false,
});

/**
 * Groups, and collapsing, for the flow it is on, with the commands `group.create`, `group.dissolve`, `group.collapse`
 * and `group.expand`. Drive it with the commands, with `injectGrouping()`, or in the template with
 * `#grouping="wlGrouping"`. A node that is dropped on a group becomes its child.
 *
 * What is collapsed is kept in the `data` of the nodes and edges, under the key `wlGrouping`, so it is saved with them.
 *
 * Inside `<wl-flow-provider>`, put it on the provider or on the flow.
 *
 * @example
 * ```html
 * <wire-loom wlGrouping [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlGrouping], [wlFlow][wlGrouping], wl-flow-provider[wlGrouping]',
  exportAs: 'wlGrouping',
})
export class WlGrouping implements FlowGrouping {
  /**
   * The type of the nodes that are groups: that take in what is dropped on them and that can be dissolved. Of several
   * the first one is the type of a new group.
   *
   * @default 'group'
   */
  readonly groupType = input<string | readonly string[]>('group');

  /**
   * The space between the border of a new group and its nodes, in flow units.
   *
   * @default 20
   */
  readonly groupPadding = input(20, { transform: numberAttribute });

  /**
   * Whether a node that is dropped on a group becomes its child, and one that is dropped beside its group leaves it.
   *
   * @default true
   */
  readonly groupOnDrop = input(true, { transform: booleanAttribute });

  /**
   * The size of a node whose children are hidden, `null` to leave it as large as it is.
   *
   * @default `{ width: 150, height: 40 }`
   */
  readonly collapsedSize = input<Readonly<Dimensions> | null>({ width: 150, height: 40 });

  /**
   * The type that takes the place of the type `group` while the group is collapsed. The built-in one shows no label and
   * has no handles, so no edge could end there. Set `null` when `group` is a component of your own.
   *
   * @default 'default'
   */
  readonly collapsedType = input<string | null>('default');

  private readonly runtime = injectFlowRuntime();
  private readonly idFactory = inject(ID_FACTORY, { optional: true });
  private ended = false;

  /** Whether a node is selected that can become part of a group. */
  readonly canCreate = computed(() => this.anySelected(() => true));
  /** Whether a group is selected. */
  readonly canDissolve = computed(() => this.anySelected((node) => this.isGroup(node)));
  /** Whether a node is selected that has something to hide. */
  readonly canCollapse = computed(() => {
    const { nodes, edges } = this.runtime;
    return this.anySelected(
      (node) =>
        !nodeMark(node)?.collapsed &&
        nodes.children(node.id).length + edges.connections({ nodeId: node.id, type: 'source' }).length > 0,
    );
  });
  /** Whether a collapsed node is selected. */
  readonly canExpand = computed(() => this.anySelected((node) => nodeMark(node)?.collapsed !== undefined));

  constructor() {
    const { commands, nodes, transactions } = this.runtime;
    const registered = inject(Groupings).of(commands);
    registered.set(this);
    const canExecute = (): boolean => nodes.ids().length > 0;
    const ends = [
      transactions.intercept((changes, next, meta) => {
        next(this.follow(changes, meta));
      }),
      transactions.guard({ beforeDelete: (elements) => this.withTrueEdges(elements) }),
      commands.register({
        id: 'group.create',
        title: 'Group',
        tool: {
          description:
            'Puts a new group node around nodes and makes them its children. They stay where they are on the screen. Returns the id of the group, or null when no visible node was given.',
          inputSchema: inputOf({
            nodes: targets('The ids of the nodes to group.'),
            data: {
              type: 'object',
              additionalProperties: true,
              description: 'The data of the group, for example {"label": "Billing"}.',
            },
          }),
          outputSchema: { type: ['string', 'null'] },
        },
        canExecute,
        execute: (options) => this.create(options as CreateGroupOptions | undefined),
      }),
      commands.register({
        id: 'group.dissolve',
        title: 'Ungroup',
        tool: {
          description:
            'Removes group nodes and the edges connected to the groups themselves. The nodes inside stay, with their edges and where they are on the screen. Returns the ids of the groups that are gone.',
          inputSchema: inputOf({ nodes: targets('The ids of the groups.') }),
          outputSchema: ids,
          consequential: true,
        },
        canExecute,
        execute: (options) => this.dissolve(options as GroupTargets | undefined),
      }),
      commands.register({
        id: 'group.collapse',
        title: 'Collapse',
        tool: {
          description:
            'Collapses nodes: hides what is inside of each and shows the edges from there at the node itself. Nothing is deleted, and group.expand brings it back. Returns the ids of the nodes that were collapsed; one that is hidden, collapsed or has nothing to hide is not among them.',
          inputSchema: inputOf({
            nodes: targets('The ids of the nodes to collapse.'),
            by: {
              type: 'string',
              enum: ['children', 'edges'],
              description:
                'What to hide: the children of the node, or every node that can be reached from it along the direction of the edges. By default the children, and for a node without children the edges.',
            },
          }),
          outputSchema: ids,
        },
        canExecute,
        execute: (options) => this.collapse(options as CollapseOptions | undefined),
      }),
      commands.register({
        id: 'group.expand',
        title: 'Expand',
        tool: {
          description:
            'Shows again what group.collapse has hidden, with every edge at the node it belongs to. Of nodes collapsed inside each other the outer one comes first. Returns the ids of the nodes that were expanded.',
          inputSchema: inputOf({ nodes: targets('The ids of the collapsed nodes.') }),
          outputSchema: ids,
        },
        canExecute,
        execute: (options) => this.expand(options as GroupTargets | undefined),
      }),
    ];
    inject(DestroyRef).onDestroy(() => {
      this.ended = true;
      for (const end of ends) end();
      registered.update((grouping) => (grouping === this ? undefined : grouping));
    });
  }

  /** Makes nodes the children of a new group. Returns the id of the group, `null` when there was nothing to group. */
  create({ nodes: wanted, data = {} }: CreateGroupOptions = {}): string | null {
    const { nodes, selection } = this.runtime;
    let id: string | undefined;
    this.write(
      this.meta('group'),
      (graph) => {
        const members = membersOf(graph, this.ownOf(wanted ?? nodes.selectedIds()));
        if (members.length === 0) return undefined;
        id = this.newId(data);
        const shape = { id, type: this.types()[0] ?? 'group', data, padding: this.groupPadding() };
        return createGroup(graph, members, shape, this.placement());
      },
      () => {
        if (id !== undefined && !wanted) selection.replace({ nodes: [id] });
      },
    );
    const made = id;
    if (made === undefined || !(this.isControlled() || this.nodeNow(made))) return null;
    if (!wanted) selection.setBoxActive(false);
    return made;
  }

  /** Removes groups and keeps their children. Returns the ids of the groups that are gone. */
  async dissolve({ nodes: wanted }: GroupTargets = {}): Promise<string[]> {
    const { events, nodes, edges, selection, transactions } = this.runtime;
    // Whoever asks, for example an agent, may be gone when the guard answers.
    const meta = this.meta('ungroup');
    const asked = untracked(() =>
      getElementsToRemove({
        nodesToRemove: this.ownOf(wanted ?? nodes.selectedIds()).map((id) => ({ id })),
        // Only the groups, so that their children are not among what is removed.
        nodes: this.graph().nodes.filter((node) => this.isGroup(node) && !node.hidden),
        edges: edges.ids().flatMap((id) => edges.edge(id) ?? []),
      }),
    );
    if (asked.nodes.length === 0) return [];
    const answer = transactions.beforeDelete(asked);
    const accepted = answer instanceof Promise ? await answer : answer;
    const groups = asked.nodes.filter(({ id }) => accepted?.nodes.some((node) => node.id === id));
    if (groups.length === 0 || this.ended) return [];

    const before = untracked(() => edges.list());
    const removed = { nodes: new Set<string>(), edges: new Set<string>() };
    // What is left in the changesets is what goes, in every state mode: an interceptor may keep some.
    const stops = [
      events.on('nodeChanges', (changes) => {
        for (const { id } of changes.getByType('remove')) removed.nodes.add(id);
      }),
      events.on('edgeChanges', (changes) => {
        for (const { id } of changes.getByType('remove')) removed.edges.add(id);
      }),
    ];
    // Who works on with the group works on with what was in it.
    const freed = groups.filter(({ selected }) => selected).flatMap(({ id }) => untracked(() => nodes.children(id)));
    this.write(
      meta,
      (graph) => groups.reduce((left, { id }) => dissolveGroup(left, id, this.placement()), graph),
      () => {
        selection.select({ nodes: freed.filter((id) => !this.nodeNow(id)?.hidden) });
      },
    );
    // Inside of another transaction the write happens when its function has returned.
    if (transactions.openMeta()) await Promise.resolve();
    for (const stop of stops) stop();
    const deleted = {
      nodes: groups.filter(({ id }) => removed.nodes.has(id)),
      edges: before.filter(({ id }) => removed.edges.has(id)),
    };
    if (deleted.edges.length > 0) events.emit('edgesDelete', deleted.edges);
    if (deleted.nodes.length > 0) {
      events.emit('nodesDelete', deleted.nodes);
      events.emit('delete', deleted);
    }
    return deleted.nodes.map(({ id }) => id);
  }

  /** Collapses nodes. Returns the ids of the ones that were collapsed. */
  collapse({ nodes, by }: CollapseOptions = {}): string[] {
    const look = { size: this.collapsedSize(), type: this.collapsedType() };
    return this.each('collapse', nodes, true, (graph, id) => collapseNode(graph, id, by, look, this.placement()));
  }

  /** Expands nodes. Returns the ids of the ones that were expanded. */
  expand({ nodes }: GroupTargets = {}): string[] {
    return this.each('expand', nodes, false, (graph, id) => expandNode(graph, id, this.placement()));
  }

  /** Collapses a node, or expands it when it is collapsed. */
  toggle(id: string): void {
    if (untracked(() => this.isCollapsed(id))) this.expand({ nodes: [id] });
    else this.collapse({ nodes: [id] });
  }

  /** Whether a node is collapsed. */
  isCollapsed(id: string): boolean {
    const node = this.runtime.nodes.node(id);
    return node !== undefined && nodeMark(node)?.collapsed !== undefined;
  }

  /** Does something with one node after the other, the outer ones first, as one transaction. */
  private each(
    label: string,
    wanted: readonly string[] | undefined,
    collapsed: boolean,
    change: (graph: Graph, id: string) => Graph | undefined,
  ): string[] {
    const done: string[] = [];
    this.write(this.meta(label), (graph) => {
      const chosen = new Set(this.ownOf(wanted ?? this.runtime.nodes.selectedIds()));
      let next = graph;
      for (const { id } of parentsFirst(graph.nodes)) {
        const changed = chosen.has(id) ? change(next, id) : undefined;
        if (!changed) continue;
        next = changed;
        done.push(id);
      }
      return next;
    });
    return this.isControlled() ? done : done.filter((id) => untracked(() => this.isCollapsed(id)) === collapsed);
  }

  /** A controlled application gets the changes and applies them later, so nobody can look whether it has. */
  private isControlled(): boolean {
    return this.runtime.options.get('controlled')();
  }

  /** Writes what a plan makes of the graph, and what is to be done `then`, as one transaction. */
  private write(meta: Partial<TransactionMeta>, plan: (graph: Graph) => Graph | undefined, then?: () => void): void {
    const { transactions } = this.runtime;
    transactions.transact(() => {
      untracked(() => {
        const before = this.graph();
        const after = plan(before);
        if (after) transactions.commit(this.changes(before, after));
        then?.();
      });
    }, meta);
  }

  /** The meta of the transaction around the caller, which an agent has opened, or of one of the user. */
  private meta(label: string): Partial<TransactionMeta> {
    return this.runtime.transactions.openMeta() ?? { origin: 'user', label };
  }

  /** What a transaction needs besides its own changes, so that groups and collapsed nodes stay in order. */
  private follow(changes: TransactionChanges, { origin, gesture }: TransactionMeta): TransactionChanges {
    // What is undone, redone or comes from another participant has been through here once.
    if (origin === 'history' || origin === 'remote' || !this.runtime.nodes.arrayConnected()) return changes;
    const dropped = this.groupOnDrop() && drags.has(gesture) ? this.ownOf(droppedNodes(changes)) : [];
    if (dropped.length === 0 && !touchesGroups(changes)) return changes;

    const before = this.graph();
    const nodes = applyNodeChanges(before.nodes, changes.nodeChanges);
    const edges = applyEdgeChanges(before.edges, changes.edgeChanges);
    const after = {
      nodes: changes.nodeOrder ? orderElements(nodes, changes.nodeOrder) : nodes,
      edges: changes.edgeOrder ? orderElements(edges, changes.edgeOrder) : edges,
    };
    const placed = dropNodes(after, dropped, (node) => this.isGroup(node), this.placement());
    const settled = settle(placed, (id) => this.runtime.nodes.node(id) !== undefined);
    if (settled === after) return changes;
    const more = this.changes(after, settled);
    return {
      ...changes,
      ...more,
      nodeChanges: [...changes.nodeChanges, ...more.nodeChanges],
      edgeChanges: [...changes.edgeChanges, ...more.edgeChanges],
    };
  }

  /**
   * An edge goes with the nodes it belongs to, and not with the collapsed one it is shown at: when a node goes that
   * has hidden what follows it, the hidden nodes come back, and so do their edges.
   */
  private withTrueEdges({ nodes, edges }: FlowElements): FlowElements {
    const going = new Set(nodes.map(({ id }) => id));
    const isLost = (edge: Edge): boolean => going.has(trueEnd(edge, 'source')) || going.has(trueEnd(edge, 'target'));
    const isShownThere = (edge: Edge): boolean => going.has(edge.source) || going.has(edge.target);
    const asked = new Set(edges.map(({ id }) => id));
    const others = this.runtime.edges.list().filter((edge) => isMarked(edge) && !asked.has(edge.id) && isLost(edge));
    return { nodes, edges: [...edges.filter((edge) => isLost(edge) || !isShownThere(edge)), ...others] };
  }

  /**
   * The nodes and edges to work on. Without an array the nodes are those of a template, which says itself what is a
   * child of what and what is hidden: nothing of that can be written.
   */
  private graph(): Graph {
    const { nodes, edges } = this.runtime;
    return { nodes: nodes.arrayConnected() ? nodes.list() : [], edges: edges.list() };
  }

  /** Without the nodes of a template, for a flow that has both kinds. */
  private ownOf(ids: readonly string[]): readonly string[] {
    return ids.filter((id) => !this.runtime.nodes.isDeclared(id));
  }

  /** What to write. A node of a template takes its position only, and would jump with half of a change. */
  private changes(before: Graph, after: Graph): TransactionChanges {
    const { nodeChanges, ...rest } = changesBetween(before, after);
    return { ...rest, nodeChanges: nodeChanges.filter(({ id }) => !this.runtime.nodes.isDeclared(id)) };
  }

  private placement(): PlacementOptions {
    const { nodes, options } = this.runtime;
    return {
      nodeOrigin: options.get('nodeOrigin')(),
      nodeExtent: options.get('nodeExtent')(),
      measured: (id) => nodes.measured(id),
    };
  }

  private types(): readonly string[] {
    const type = this.groupType();
    return typeof type === 'string' ? [type] : type;
  }

  private isGroup(node: Node): boolean {
    return this.types().includes(nodeMark(node)?.open?.type ?? node.type ?? '');
  }

  private anySelected(test: (node: Node) => boolean): boolean {
    const { nodes } = this.runtime;
    return (
      nodes.arrayConnected() &&
      this.ownOf(nodes.selectedIds()).some((id) => {
        const node = nodes.node(id);
        return node !== undefined && !node.hidden && test(node);
      })
    );
  }

  private nodeNow(id: string): Node | undefined {
    return untracked(() => this.runtime.nodes.node(id));
  }

  /** An id no node has. */
  private newId(data: object): string {
    const base = this.idFactory?.('node', { type: this.types()[0], data }) ?? 'group';
    let id = base;
    for (let number = 2; this.nodeNow(id); number += 1) id = `${base}-${String(number)}`;
    return id;
  }
}
