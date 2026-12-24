import { DestroyRef, Directive, computed, inject, input, signal, untracked } from '@angular/core';
import {
  ConnectionMode,
  type Connection,
  type ConnectionState,
  type Edge,
  type EdgeChange,
  type HandleRef,
  type HandleType,
  type Node,
} from '@wireloom/kernel';
import { injectFlowEvent, injectFlowRuntime, type ChangeInterceptor } from '@wireloom/primitives';
import { describeRefusal } from './describe-refusal';
import { injectPortRegistry, type PortRules } from './port-registry';
import type { FlowPorts, Port, PortMessage, PortRefusal, PortResolver, PortType, PortTypes } from './types';

/** What a question about a connection leaves out and adds, besides the edges of the flow. */
interface Edit {
  /** The edges that do not count: the one that is being moved, or that goes in the same step. */
  readonly without?: ReadonlySet<string> | undefined;
  /** The edges that come in the same step. */
  readonly added?: readonly Edge[];
  /** The nodes that come in the same step. */
  readonly nodes?: ReadonlyMap<string, Node>;
}

const isSameHandle = (a: HandleRef, b: HandleRef): boolean =>
  a.nodeId === b.nodeId && a.type === b.type && a.handleId === b.handleId;

const oppositeOf = (type: HandleType): HandleType => (type === 'source' ? 'target' : 'source');

function connects(from: HandleRef, to: HandleRef): Connection {
  const [source, target] = from.type === 'target' ? [to, from] : [from, to];
  return {
    source: source.nodeId,
    sourceHandle: source.handleId,
    target: target.nodeId,
    targetHandle: target.handleId,
  };
}

/** The two ends of a connection that is dragged, once it has found a handle. */
function draggedBetween(state: Pick<ConnectionState, 'fromHandle' | 'toHandle'>): Connection | null {
  const [from, to] = [state.fromHandle, state.toHandle].map(
    (handle) => handle && { nodeId: handle.nodeId, handleId: handle.id ?? null, type: handle.type },
  );
  return from && to ? connects(from, to) : null;
}

function takes(types: PortTypes, target: Port, source: Port): boolean {
  const type: PortType | undefined = Object.hasOwn(types, target.type) ? types[target.type] : undefined;
  return target.type === source.type || type?.accepts === '*' || (type?.accepts?.includes(source.type) ?? false);
}

/**
 * Rules for connections: types of ports that fit or do not fit, and a maximum per port. Say what a handle is with
 * `wlPort` on it, or with `portOf` for all of them. A handle that is no port has no rules.
 *
 * The rules are a `canConnect` guard, so they hold for a drag, for two clicks, for an edge that is moved and for an
 * agent, and `isValidConnection` and the guards of the application have to agree as well. Edges your application
 * writes itself are not checked.
 *
 * Inside `<wl-flow-provider>`, put it on either of the two.
 *
 * @example
 * ```html
 * <wire-loom [wlPorts]="{ number: { accepts: ['integer'] }, integer: {}, text: { accepts: '*' } }" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlPorts], [wlFlow][wlPorts], wl-flow-provider[wlPorts]',
  exportAs: 'wlPorts',
})
export class WlPorts implements FlowPorts {
  /** The types of the ports, by name. */
  readonly wlPorts = input.required<PortTypes>();

  /**
   * What a handle without `wlPort` is. Use it when the type of a port is in the data of its node, and when agents
   * connect nodes that are not rendered, as with `onlyRenderVisibleElements`.
   */
  readonly portOf = input<PortResolver>();

  /**
   * Puts a refusal into words.
   *
   * @default a sentence in English
   */
  readonly portMessage = input<PortMessage>(describeRefusal);

  private readonly runtime = injectFlowRuntime();
  private readonly registry = injectPortRegistry();
  /** The edge of which the user is moving an end. */
  private readonly moved = signal<string | undefined>(undefined);
  /** The answer to the last question of a gesture. */
  private asked: PortRefusal | null = null;
  /** Why the last connection was not made. */
  private readonly last = signal<PortRefusal | null>(null);

  private readonly from = computed<HandleRef | null>(
    () => {
      const { inProgress, fromHandle } = this.runtime.connection.ends();
      return inProgress
        ? { nodeId: fromHandle.nodeId, handleId: fromHandle.id ?? null, type: fromHandle.type }
        : this.runtime.connection.clickStart();
    },
    { equal: (a, b) => a === b || (a !== null && b !== null && isSameHandle(a, b)) },
  );

  /**
   * Why the connection the user is making, or has just tried to make, is refused. `null` while nothing is wrong, and
   * again when the next connection starts.
   */
  readonly refusal = computed(() => {
    const state = this.runtime.connection.ends();
    const dragged = state.inProgress && state.isValid === false ? draggedBetween(state) : null;
    return dragged ? this.explain(dragged) : this.last();
  });

  constructor() {
    const { transactions } = this.runtime;
    /** A gesture asks outside of every transaction, an agent inside of its own. */
    const isGesture = (): boolean => transactions.openMeta() === undefined;
    const ends = [
      transactions.guard({
        canConnect: (connection) => {
          if (!isGesture()) return this.ask(connection) === null;
          this.asked = this.explain(connection);
          return this.asked === null;
        },
        // Once more: since the pointer was let go, a guard has taken its time or another participant was faster.
        beforeConnect: (connection) => this.agrees(connection, isGesture()),
        beforeReconnect: (edge, old) => this.agrees(edge, isGesture(), new Set([old.id])),
      }),
      transactions.intercept(this.checkAgent),
    ];
    const forget = (): void => {
      this.asked = null;
      this.last.set(null);
    };
    injectFlowEvent('connectStart', forget);
    injectFlowEvent('clickConnectStart', forget);
    injectFlowEvent('reconnectStart', ({ edge }) => {
      this.moved.set(edge.id);
    });
    injectFlowEvent('connectEnd', ({ connectionState }) => {
      const dragged = connectionState.isValid === false && draggedBetween(connectionState);
      if (dragged) this.tell(this.explain(dragged));
    });
    injectFlowEvent('reconnectEnd', () => {
      this.moved.set(undefined);
    });
    // Its state does not say which handle was clicked, but the guard was asked a moment ago.
    injectFlowEvent('clickConnectEnd', () => {
      this.tell(this.asked);
    });
    const rules: PortRules = {
      refusal: this.refusal,
      explain: this.explain.bind(this),
      isFull: this.isFull.bind(this),
      fits: this.fits.bind(this),
    };
    this.registry.rules.set(rules);
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
      this.registry.rules.update((current) => (current === rules ? undefined : current));
    });
  }

  /**
   * Why the ports would refuse a connection. It changes nothing.
   *
   * @param connection - a connection, or an edge, which does not count against its own maximum
   * @returns the reason, `null` when they agree
   */
  explain(connection: Connection | Edge): PortRefusal | null {
    const moved = this.moved();
    return this.ask(connection, moved === undefined ? {} : { without: new Set([moved]) });
  }

  private isFull(handle: HandleRef): boolean {
    const max = this.port(handle)?.max;
    return max !== undefined && this.count(handle) >= max;
  }

  private fits(handle: HandleRef): boolean | null {
    const from = this.from();
    if (!from || isSameHandle(from, handle)) return null;
    const isStrict = this.runtime.options.get('connectionMode')() === ConnectionMode.Strict;
    return !(isStrict && from.type === handle.type) && this.explain(connects(from, handle)) === null;
  }

  private ask(connection: Connection | Edge, given: Edit = {}): PortRefusal | null {
    const own = 'id' in connection ? [connection.id] : [];
    const edit: Edit = { ...given, without: new Set([...own, ...(given.without ?? [])]) };
    const { source, sourceHandle = null, target, targetHandle = null } = connection;
    const from = this.resolve(source, sourceHandle, 'source');
    const to = this.resolve(target, targetHandle, 'target');
    const ports = { source: this.port(from, edit), target: this.port(to, edit) };
    const refuse = (refusal: Pick<PortRefusal, 'reason' | 'handle' | 'max'>): PortRefusal => {
      const reason = { ...refusal, ...ports, connection: { source, sourceHandle, target, targetHandle } };
      return { ...reason, message: this.portMessage()(reason, this.wlPorts()) };
    };
    if (ports.source && ports.target && !takes(this.wlPorts(), ports.target, ports.source)) {
      return refuse({ reason: 'type', handle: to });
    }
    for (const [handle, port] of [[from, ports.source] as const, [to, ports.target] as const]) {
      const max = port?.max;
      if (max !== undefined && this.count(handle, edit) >= max) return refuse({ reason: 'full', handle, max });
    }
    return null;
  }

  /** The last word before the edge is written. */
  private agrees(connection: Connection | Edge, isGesture: boolean, without?: ReadonlySet<string>): boolean {
    const refusal = this.ask(connection, { without });
    if (isGesture) this.tell(refusal);
    return refusal === null;
  }

  /** Keeps the reason, and says it to somebody who does not see the ports. */
  private tell(refusal: PortRefusal | null): void {
    if (!refusal) return;
    this.last.set(refusal);
    if (refusal.message) this.runtime.announcer.announce(refusal.message);
  }

  /**
   * An agent adds several edges at once. Its guards are asked for each of them before the first one is there, so
   * together they could be too many for a port.
   */
  private readonly checkAgent: ChangeInterceptor = (changes, next, { origin }) => {
    if (origin !== 'agent' || !changes.edgeChanges.some(({ type }) => type === 'add')) {
      next(changes);
      return;
    }
    const nodes = new Map(
      changes.nodeChanges.flatMap((change) => (change.type === 'add' ? [[change.item.id, change.item]] : [])),
    );
    const without = new Set(changes.edgeChanges.flatMap((change) => (change.type === 'remove' ? [change.id] : [])));
    const added: Edge[] = [];
    const isAllowed = (change: EdgeChange): boolean => {
      if (change.type !== 'add') return true;
      const refusal = untracked(() => this.ask(change.item, { nodes, without, added }));
      if (!refusal) added.push(change.item);
      return refusal === null;
    };
    next({ ...changes, edgeChanges: changes.edgeChanges.filter(isAllowed) });
  };

  private port(handle: HandleRef, { nodes }: Edit = {}): Port | undefined {
    const port = this.registry.port(handle);
    const portOf = this.portOf();
    if (port || !portOf) return port;
    const node = this.runtime.nodes.node(handle.nodeId) ?? nodes?.get(handle.nodeId);
    return node && portOf(handle, node);
  }

  /** How many edges have an end at a handle. */
  private count(handle: HandleRef, { without, added = [] }: Edit = {}): number {
    const present = this.runtime.edges.connections({ nodeId: handle.nodeId });
    const edges = [...present.filter(({ edgeId }) => !without?.has(edgeId)), ...added];
    return edges
      .flatMap(({ source, sourceHandle, target, targetHandle }) => [
        this.resolve(source, sourceHandle, 'source'),
        this.resolve(target, targetHandle, 'target'),
      ])
      .filter((end) => isSameHandle(end, handle)).length;
  }

  /**
   * The handle at the end of an edge, as the flow draws it: without an id it is the first one, and in loose mode an
   * edge may start at a target handle.
   */
  private resolve(nodeId: string, handleId: string | null | undefined, type: HandleType): HandleRef {
    const bounds = this.runtime.nodes.handles(nodeId);
    for (const side of [type, oppositeOf(type)]) {
      const handles = bounds?.[side] ?? [];
      const found = handleId ? handles.find(({ id }) => id === handleId) : handles[0];
      if (found) return { nodeId, handleId: found.id ?? null, type: side };
    }
    return { nodeId, handleId: handleId ?? null, type };
  }
}
