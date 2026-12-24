import { Injector, computed, inject, runInInjectionContext, untracked, type Signal } from '@angular/core';
import {
  arrayOf,
  calculateNodePosition,
  getAncestorIds,
  getElementsToRemove,
  isConnectionValid,
  moveNodes,
  toolRefusal,
  validateInput,
  type Connection,
  type Edge,
  type FlowToolIssue,
  type FlowToolRefusal,
  type JsonSchema,
  type JsonValue,
  type Node,
  type NodeChange,
  type TransactionChanges,
} from '@wireloom/kernel';
import {
  DRAG_MODIFIERS,
  injectExtensions,
  injectFlowRuntime,
  type FlowElements,
  type FlowTool,
  type MaybePromise,
  type TransactionMeta,
} from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS } from '@wireloom/primitives/agent-tools';
import { endOfEdge } from './end-of-edge';
import { Refused, toPointer, type JsonObject } from './json';
import { applyPatch, parsePointer, type PatchOperation } from './json-patch';
import { StateViews, planState, toChanges, type Elements, type StatePlan } from './plan-state';
import { limits, rules, type ElementKind } from './shared-elements';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** The diagram as an agent sees it, for `state` of the run input. */
export interface AgUiState {
  /** The nodes by id. Missing when agents may not read them. */
  readonly nodes?: JsonObject;
  /** The edges by id. Missing when agents may not read them. */
  readonly edges?: JsonObject;
}

const text = (maxLength: number): JsonSchema => ({ type: 'string', maxLength });
const patchSchema = arrayOf(
  {
    type: 'object',
    properties: {
      op: { type: 'string', enum: ['add', 'remove', 'replace', 'move', 'copy', 'test'] },
      path: text(4_000),
      from: text(4_000),
      value: {},
    },
    required: ['op', 'path'],
    additionalProperties: true,
  },
  { maxItems: 10_000 },
);

/** Thrown to take back a preview. */
const endOfPreview = new Error('This was a preview.');

const notAllowed = 'The application does not allow this connection, or there is one like it.';
const notDeleted = 'This cannot be deleted.';

/** What is left of a plan after the options and the guards. */
interface Decision {
  readonly plan: StatePlan;
  /** Everything that goes, with the children and edges of what the agent has left out. */
  readonly removed: FlowElements;
  /** The two lists of the diagram the plan was made of. */
  readonly basis: readonly unknown[];
  /** What the application was asked about, to compare. */
  readonly question: string;
}

const handlesOf = ({ source, target, sourceHandle, targetHandle }: Edge | Connection): string =>
  JSON.stringify([source, sourceHandle ?? null, target, targetHandle ?? null]);

const idsOf = (list: readonly { readonly id: string }[]): string[] => list.map(({ id }) => id);

/**
 * The diagram as shared state. What an agent sends here has the rules of the tool `graph.patch`: it must be exposed,
 * it asks for a confirmation when something is deleted, and it keeps to the flags, the extents and the guards. The
 * difference is that a change is applied as a whole or not at all.
 */
export class SharedState {
  private readonly runtime = injectFlowRuntime();
  private readonly injector = inject(Injector);
  private readonly options = inject(AGENT_TOOL_OPTIONS, { optional: true });
  private readonly dragModifiers = injectExtensions(DRAG_MODIFIERS);
  private readonly views = new StateViews(this.options?.project);

  /** The document, for the run input. */
  readonly state: Signal<AgUiState> = computed(() => ({
    ...(this.tool('graph.getNodes') && { nodes: this.views.listOf('nodes', this.runtime.nodes.list()) }),
    ...(this.tool('graph.getEdges') && { edges: this.views.listOf('edges', this.runtime.edges.list()) }),
  }));

  /** The tool of a command, when an agent may call it now. */
  tool(command: string): FlowTool | undefined {
    return this.runtime.tools.tools().find((tool) => tool.command === command);
  }

  /** Whether an agent sees an element, by its id. */
  isSeen(kind: ElementKind, id: string): boolean {
    const element = kind === 'nodes' ? this.runtime.nodes.node(id) : this.runtime.edges.edge(id);
    return element !== undefined && this.views.of(kind, element) !== undefined;
  }

  /**
   * Makes the diagram what a snapshot says.
   *
   * @param snapshot - what the agent sent
   * @param signal - ends the wait for an answer of the application
   * @returns why nothing was changed, or `undefined`
   */
  replace(snapshot: unknown, signal: AbortSignal): Promise<FlowToolRefusal | undefined> {
    return this.change('STATE_SNAPSHOT', signal, () => {
      const wanted = this.checked({}, snapshot);
      return () => wanted;
    });
  }

  /**
   * Applies a JSON Patch.
   *
   * @param delta - what the agent sent
   * @param signal - ends the wait for an answer of the application
   * @returns why nothing was changed, or `undefined`
   */
  patch(delta: unknown, signal: AbortSignal): Promise<FlowToolRefusal | undefined> {
    return this.change('STATE_DELTA', signal, () => {
      const operations = this.checked(patchSchema, delta) as unknown as readonly PatchOperation[];
      onlyFields(operations);
      return (state) => applyPatch(state, operations);
    });
  }

  private checked(schema: JsonSchema, value: unknown): JsonValue {
    const checked = validateInput(schema, value, limits);
    if (!checked.ok) throw new Refused(checked.issues, 'invalid-input');
    return checked.value as JsonValue;
  }

  private async change(
    label: string,
    signal: AbortSignal,
    read: () => (state: JsonValue) => JsonValue,
  ): Promise<FlowToolRefusal | undefined> {
    try {
      const toWanted = read();
      return await this.apply(label, signal, () => this.decide(toWanted));
    } catch (error) {
      if (error instanceof Refused) {
        const message = 'The shared state was not changed. The issues say why. The next run has the state as it is.';
        return toolRefusal(error.code, message, error.issues);
      }
      const details = error instanceof Error ? (error.stack ?? error.message) : String(error);
      this.runtime.diagnostics.report('state-failed', `A change of the shared state failed. ${details}`);
      return toolRefusal(
        'failed',
        'An error in the application ended the change. The next run has the state as it is.',
      );
    }
  }

  private async apply(
    label: string,
    signal: AbortSignal,
    decide: () => Decision,
  ): Promise<FlowToolRefusal | undefined> {
    const unavailable = (): FlowToolRefusal | undefined => {
      if (signal.aborted) return toolRefusal('unavailable', 'The run or the diagram has ended. Nothing was changed.');
      return untracked(() => this.tool('graph.patch')) ? undefined : readOnly();
    };
    /** The same decision in the diagram as it is now. Whoever was asked has agreed to nothing else. */
    const again = (decision: Decision): Decision => {
      if (this.basis().every((list, index) => list === decision.basis[index])) return decision;
      const now = decide();
      if (now.question === decision.question) return now;
      throw new Refused([{ path: '', message: 'The diagram has changed while the application was asked.' }]);
    };

    let refusal = unavailable();
    if (refusal) return refusal;
    let decision = decide();
    refusal = (await this.confirm(decision, signal)) ?? unavailable();
    if (refusal) return refusal;
    decision = again(decision);
    const edges = await this.askGuards(decision, signal);
    refusal = unavailable();
    if (refusal) return refusal;
    this.write(again(decision), edges, label);
    return undefined;
  }

  // --- Deciding

  private basis(): readonly unknown[] {
    return untracked(() => [this.runtime.nodes.list(), this.runtime.edges.list()]);
  }

  /** What the agent wants, checked against the diagram and its options. */
  private decide(toWanted: (state: JsonValue) => JsonValue): Decision {
    return untracked(() => {
      const { nodes, edges, options } = this.runtime;
      const basis = this.basis();
      const elements: Elements = {
        nodes: new Map(nodes.list().map((node) => [node.id, node])),
        edges: new Map(edges.list().map((edge) => [edge.id, edge])),
      };
      const seen = this.state();
      const plan = planState(elements, seen, toWanted(seen as JsonValue), this.options?.project);
      const issues: FlowToolIssue[] = [];
      const refuse = (kind: ElementKind, id: string, message: string, ...path: string[]): void => {
        issues.push({ path: toPointer(kind, id, ...path), message });
      };

      const moves = new Map(plan.moves.map((move) => [move.id, move]));
      const nodesDraggable = options.get('nodesDraggable')();
      for (const id of moves.keys()) {
        if (!(elements.nodes.get(id)?.draggable ?? nodesDraggable)) {
          refuse('nodes', id, 'The node cannot be moved.', 'position');
        }
      }

      // As the delete key does it, in the diagram as it would be: a child that has moved out stays.
      const reconnected = new Map(plan.reconnect.map(({ after }) => [after.id, after]));
      const isRemoving = plan.remove.nodes.length + plan.remove.edges.length > 0;
      const removed: FlowElements = isRemoving
        ? getElementsToRemove({
            nodesToRemove: plan.remove.nodes.map((id) => ({ id })),
            edgesToRemove: plan.remove.edges.map((id) => ({ id })),
            nodes: nodes.list().map((node) => {
              const { parentId } = moves.get(node.id) ?? {};
              return parentId === undefined ? node : ({ ...node, parentId: parentId ?? undefined } as Node);
            }),
            // With the default options, which may say that an edge stays.
            edges: edges.ids().flatMap((id) => reconnected.get(id) ?? edges.edge(id) ?? []),
          })
        : { nodes: [], edges: [] };
      const [goingNodes, goingEdges] = [new Set(idsOf(removed.nodes)), new Set(idsOf(removed.edges))];
      for (const id of plan.remove.nodes) if (!goingNodes.has(id)) refuse('nodes', id, notDeleted);
      for (const id of plan.remove.edges) if (!goingEdges.has(id)) refuse('edges', id, notDeleted);
      // A child or an edge that may not be deleted would be left without its node.
      const leaves = (id: string | undefined, kept: boolean): boolean => id !== undefined && kept && goingNodes.has(id);
      if (isRemoving) {
        for (const { id, parentId } of nodes.list()) {
          if (leaves(moves.get(id)?.parentId === undefined ? parentId : undefined, !goingNodes.has(id))) {
            refuse('nodes', parentId ?? '', notDeleted);
          }
        }
        for (const id of edges.ids()) {
          const edge = reconnected.get(id) ?? edges.edge(id);
          for (const end of [edge?.source, edge?.target]) {
            if (leaves(end, !goingEdges.has(id))) refuse('nodes', end ?? '', notDeleted);
          }
        }
        const gone = 'This node goes with the one it is inside of.';
        for (const { id, parentId } of plan.addNodes) if (leaves(parentId, true)) refuse('nodes', id, gone, 'parentId');
        for (const { id, source, target } of plan.addEdges) {
          if (leaves(source, true)) refuse('edges', id, gone, 'source');
          if (leaves(target, true)) refuse('edges', id, gone, 'target');
        }
      }

      for (const { before, after } of plan.reconnect) {
        const rule = edges.edge(before.id)?.reconnectable ?? true;
        for (const end of ['source', 'target'] as const) {
          const handle = `${end}Handle` as const;
          const isMoved = before[end] !== after[end] || (before[handle] ?? null) !== (after[handle] ?? null);
          if (isMoved && rule !== true && rule !== end) refuse('edges', before.id, notAllowed, end);
        }
      }
      if (issues.length > 0) throw new Refused(issues);
      const question = JSON.stringify([
        idsOf(removed.nodes),
        idsOf(removed.edges),
        ...[...plan.addEdges, ...reconnected.values()].map((edge) => [edge.id, handlesOf(edge)]),
      ]);
      return { plan, removed, basis, question };
    });
  }

  // --- Asking

  /** Asks the application as the tool `graph.patch` does, with the same input. Returns the refusal, if there is one. */
  private async confirm({ plan, removed }: Decision, signal: AbortSignal): Promise<FlowToolRefusal | undefined> {
    const tool = untracked(() => this.tool('graph.patch'));
    const command = untracked(() => this.runtime.commands.list()).find(({ id }) => id === 'graph.patch');
    // It was there a moment ago. Without it nobody can be asked, and what nobody is asked about does not happen.
    if (!tool || !command) return readOnly();
    const changed = ({ id, item, data }: StatePlan['editNodes'][number]): object => ({
      id,
      ...item,
      ...(data && { data }),
    });
    const input = {
      add: { nodes: plan.addNodes, edges: plan.addEdges },
      update: {
        nodes: [...plan.editNodes.map(changed), ...plan.moves],
        edges: [...plan.editEdges.map(changed), ...plan.reconnect.map(({ after }) => after)],
      },
      remove: { nodes: idsOf(removed.nodes), edges: idsOf(removed.edges) },
    };
    const consequential = command.tool?.consequential;
    if (!(typeof consequential === 'function' ? consequential(input) : consequential)) return undefined;
    const confirm = this.options?.confirm;
    if (!confirm) {
      if (ngDevMode) {
        this.runtime.diagnostics.report(
          'no-confirmation',
          'An agent deleted something through the shared state, and nobody was asked. Give withAgentTools() a `confirm` function.',
        );
      }
      return undefined;
    }
    const { name, title } = tool;
    const call = { name, command: command.id, ...(title !== undefined && { title }), input, signal };
    const answer: unknown = await until(
      runInInjectionContext(this.injector, () => confirm(call)),
      signal,
    );
    return answer === true || signal.aborted
      ? undefined
      : toolRefusal('rejected', 'The user or the application did not allow the change. Nothing was changed.');
  }

  /** Asks the guards. Returns the new edges and the ones with other ends, as the guards want them. */
  private async askGuards({ plan, removed }: Decision, signal: AbortSignal): Promise<ReadonlyMap<string, Edge>> {
    const { transactions } = this.runtime;
    if (removed.nodes.length + removed.edges.length > 0) {
      const left = await until(transactions.beforeDelete(removed), signal);
      // Nobody has said no.
      if (signal.aborted) return new Map();
      const [nodes, edges] = [new Set(idsOf(left?.nodes ?? [])), new Set(idsOf(left?.edges ?? []))];
      const issues = [
        ...removed.nodes.filter(({ id }) => !nodes.has(id)).map(({ id }) => ['nodes', id] as const),
        ...removed.edges.filter(({ id }) => !edges.has(id)).map(({ id }) => ['edges', id] as const),
        // Something that only goes along may be hidden from the agent, so its name is not told.
      ].map(([kind, id]) => ({
        path: plan.remove[kind].includes(id) ? toPointer(kind, id) : '',
        message: 'The application does not allow to delete this.',
      }));
      if (issues.length > 0) throw new Refused(issues);
    }

    const others = new Set([...idsOf(removed.edges), ...plan.reconnect.map(({ after }) => after.id)]);
    const staying = untracked(() => this.runtime.edges.list()).filter(({ id }) => !others.has(id));
    const connected = new Set(staying.map(handlesOf));
    const accepted = new Map<string, Edge>();
    const questions = [
      ...plan.addEdges.map((edge) => ({ edge, before: undefined })),
      ...plan.reconnect.map(({ before, after }) => ({ edge: after, before })),
    ];
    while (questions.length > 0 && !signal.aborted) {
      let waiting: Promise<void> | undefined;
      // A guard has to find the nodes its connection is about, so it is asked in a preview.
      this.preview({ plan, removed }, () => {
        for (let next = questions.shift(); next; next = waiting ? undefined : questions.shift()) {
          const { edge, before } = next;
          const accept = (made: Edge | Connection | null | undefined): void => {
            if (signal.aborted) return;
            // Only now are the handles known.
            const key = made && handlesOf(made);
            if (!key || connected.has(key)) {
              throw new Refused([{ path: toPointer('edges', edge.id), message: notAllowed }]);
            }
            connected.add(key);
            accepted.set(edge.id, { ...edge, ...made, id: edge.id });
          };
          const answer = this.askToConnect(edge, before);
          if (answer instanceof Promise) waiting = until(answer, signal).then(accept);
          else accept(answer);
        }
      });
      await waiting;
    }
    return accepted;
  }

  private askToConnect(edge: Edge, before: Edge | undefined): MaybePromise<Edge | Connection | null> {
    const { transactions, options } = this.runtime;
    const from = endOfEdge('source', edge.source, edge.sourceHandle ?? null, this.runtime);
    const to = endOfEdge('target', edge.target, edge.targetHandle ?? null, this.runtime);
    if (!from || !to) return null;
    const connection: Connection = {
      source: from.nodeId,
      sourceHandle: from.handleId,
      target: to.nodeId,
      targetHandle: to.handleId,
    };
    const isValid = isConnectionValid(from, to, {
      connectionMode: options.get('connectionMode')(),
      isValidConnection: () =>
        runInInjectionContext(this.injector, () => from.isValidConnection?.(connection) ?? true) &&
        transactions.canConnect(connection),
    });
    if (!isValid) return null;
    return before
      ? transactions.beforeReconnect({ ...edge, ...connection }, before)
      : transactions.beforeConnect(connection);
  }

  /** Does something in the diagram as it would be, and takes that back. Nobody hears of it. */
  private preview({ plan, removed }: Pick<Decision, 'plan' | 'removed'>, ask: () => void): void {
    const { transactions } = this.runtime;
    const moves = plan.moves.filter(({ parentId }) => parentId !== undefined);
    try {
      transactions.transact(() => {
        transactions.commit(toChanges({ ...plan, remove: ids(removed), addEdges: [], reconnect: [], moves }));
        ask();
        throw endOfPreview;
      });
    } catch (error) {
      if (error !== endOfPreview) throw error;
    }
  }

  // --- Writing

  private write({ plan, removed }: Decision, edges: ReadonlyMap<string, Edge>, label: string): void {
    const { events } = this.runtime;
    const accepted = (edge: Edge): Edge => edges.get(edge.id) ?? edge;
    const going = ids(removed);
    const isGoing = new Set([...going.nodes.map((id) => `n${id}`), ...going.edges.map((id) => `e${id}`)]);
    const moves = plan.moves.filter(({ id }) => !isGoing.has(`n${id}`));
    const changes = toChanges({
      remove: going,
      addNodes: plan.addNodes,
      addEdges: plan.addEdges.map(accepted),
      editNodes: plan.editNodes.filter(({ id }) => !isGoing.has(`n${id}`)),
      editEdges: plan.editEdges.filter(({ id }) => !isGoing.has(`e${id}`)),
      moves: moves.filter(({ parentId }) => parentId !== undefined),
      reconnect: plan.reconnect
        .filter(({ after }) => !isGoing.has(`e${after.id}`))
        .map(({ before, after }) => ({ before, after: accepted(after) })),
    });

    // What the interceptors and the application let through. A deletion is told as the delete key tells it.
    const deleted = { nodes: new Set<string>(), edges: new Set<string>() };
    const changesets: (() => void)[] = [];
    const stops = (['nodes', 'edges'] as const).map((kind) =>
      events.on(kind === 'nodes' ? 'nodeChanges' : 'edgeChanges', (changeset) => {
        changesets.push(() => {
          for (const { id, type } of changeset.toArray()) if (type === 'remove') deleted[kind].add(id);
        });
      }),
    );
    try {
      this.commit(
        changes,
        moves.filter(({ parentId }) => parentId === undefined),
        { origin: 'agent', label },
      );
    } finally {
      for (const stop of stops) stop();
    }
    for (const read of changesets) read();
    const told: FlowElements = {
      nodes: removed.nodes.filter(({ id }) => deleted.nodes.has(id)),
      edges: removed.edges.filter(({ id }) => deleted.edges.has(id)),
    };
    if (told.edges.length > 0) events.emit('edgesDelete', told.edges);
    if (told.nodes.length > 0) events.emit('nodesDelete', told.nodes);
    if (told.edges.length + told.nodes.length > 0) events.emit('delete', told);
  }

  /**
   * Writes changes and then moves, as one transaction. Where one commit is enough there is no draft: a draft is written
   * and taken back before the commit, and everybody who shows the element would render it twice.
   */
  private commit(changes: TransactionChanges, moves: StatePlan['moves'], meta: Partial<TransactionMeta>): void {
    const { transactions } = this.runtime;
    const levels = this.levelsOf(moves);
    const isMoveOnly = changes.nodeChanges.length + changes.edgeChanges.length === 0;
    if (levels.length === 0) transactions.commit(changes, meta);
    else if (isMoveOnly && levels.length === 1) transactions.commit({ nodeChanges: this.moved(levels[0] ?? []) }, meta);
    else {
      transactions.transact(() => {
        transactions.commit(changes);
        for (const level of levels) transactions.commit({ nodeChanges: this.moved(level) });
      }, meta);
    }
  }

  /** The moves by how deep the node is, the parents first: how far a child may go depends on where its parent is. */
  private levelsOf(moves: StatePlan['moves']): StatePlan['moves'][] {
    const lookup = this.runtime.nodes.lookup();
    const levels = new Map<number, StatePlan['moves'][number][]>();
    for (const move of moves) {
      const depth = getAncestorIds(move.id, lookup).length;
      const level = levels.get(depth) ?? [];
      level.push(move);
      levels.set(depth, level);
    }
    return [...levels].sort(([a], [b]) => a - b).map(([, level]) => level);
  }

  /** The changes that move nodes as far as the grid, the modifiers of a drag and their extents allow. */
  private moved(moves: StatePlan['moves']): NodeChange[] {
    const { nodes, options, viewport } = this.runtime;
    const lookup = nodes.lookup();
    const context = {
      viewport: viewport.viewport(),
      geometry: { nodes: lookup, children: (parentId: string) => nodes.children(parentId) },
      options: {
        nodesDraggable: options.get('nodesDraggable')(),
        nodeOrigin: options.get('nodeOrigin')(),
        nodeExtent: options.get('nodeExtent')(),
        snapToGrid: options.get('snapToGrid')(),
        snapGrid: options.get('snapGrid')(),
        modifiers: this.dragModifiers,
      },
    };
    return runInInjectionContext(this.injector, () =>
      moves.flatMap(({ id, position }): NodeChange[] => {
        const node = lookup.get(id);
        if (!node) return [];
        // Where it is shown, which is not its `position` when that is outside of its extent.
        const { position: from } = calculateNodePosition({
          nodeId: id,
          nextPosition: node.internals.positionAbsolute,
          nodeLookup: lookup,
          nodeOrigin: context.options.nodeOrigin,
          nodeExtent: context.options.nodeExtent,
        });
        return moveNodes([id], { x: position.x - from.x, y: position.y - from.y }, context);
      }),
    );
  }
}

const readOnly = (): FlowToolRefusal =>
  toolRefusal('unavailable', 'The shared state can only be read. Nothing was changed.');

const ids = ({ nodes, edges }: FlowElements): StatePlan['remove'] => ({ nodes: idsOf(nodes), edges: idsOf(edges) });

/** Refuses an operation on one field an agent can only read. In the value of a whole element such a field is ignored. */
function onlyFields(operations: readonly PatchOperation[]): void {
  const issues = operations.flatMap(({ op, path, from }, index) => {
    const pointers = [
      ['path', op === 'test' ? '' : path] as const,
      ['from', op === 'move' ? (from ?? '') : ''] as const,
    ];
    return pointers.flatMap(([member, pointer]) => {
      const [kind, , field] = parsePointer(pointer) ?? [];
      const known = kind === 'nodes' || kind === 'edges' ? rules[kind].fields : undefined;
      return known && field !== undefined && field !== 'id' && !known.includes(field)
        ? [{ path: toPointer(index, member), message: 'This field cannot be changed through the shared state.' }]
        : [];
    });
  });
  if (issues.length > 0) throw new Refused(issues);
}

/** Waits for an answer until the signal aborts, and gives `undefined` then. */
async function until<Answer>(answer: MaybePromise<Answer>, signal: AbortSignal): Promise<Answer | undefined> {
  if (!(answer instanceof Promise)) return answer;
  let stop = (): void => undefined;
  const ended = new Promise<undefined>((resolve) => {
    stop = () => {
      resolve(undefined);
    };
    if (signal.aborted) stop();
    signal.addEventListener('abort', stop);
  });
  try {
    return await Promise.race([answer, ended]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
}
