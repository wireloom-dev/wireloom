import {
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  untracked,
  type DoCheck,
  type OnDestroy,
  type Signal,
} from '@angular/core';
import {
  defaults,
  errorMessages,
  getHandleConnectionFlags,
  type Edge,
  type HandleType,
  type IsValidConnection,
  type Position,
} from '@wireloom/kernel';
import { ElementRegistry, FlowDiagnostics, FlowMeasurer, FlowWriter, HandleRegistry } from '../contracts';
import { NODE_ID } from '../tokens';
import type { HandleDescriptor, Unregister } from '../types';
import { FLOW_SERVICES } from '../utils/flow-services';
import { followNodeId } from '../utils/node-followers';
import { shallowEqual } from '../utils/shallow-equal';
import { connectionProgressOf } from './connection-progress';

/** What a handle has to do with the connection the user is making. */
export interface HandleConnection {
  /** The connection starts here. */
  readonly connectingFrom: boolean;
  /** The connection would end here. */
  readonly connectingTo: boolean;
  /** The connection would end here and may be made. */
  readonly valid: boolean;
  /** This handle was clicked to start a connection. */
  readonly clickConnecting: boolean;
  /** The handle can be used now: to start a connection, or to end the one that is being made. */
  readonly connectionIndicator: boolean;
}

/** An empty id is none, as upstream. One function for all handles. */
const toHandleId = (id: string | null | undefined): string | null => (id === '' ? null : (id ?? null));

/**
 * Makes an element a handle: a place on a node where edges start or end.
 *
 * Handles may come, go and change at any time: their node is measured again and its edges follow. Only for a
 * handle that something else moves, such as a stylesheet, call the function of `injectUpdateNodeInternals()`.
 *
 * @example
 * ```html
 * <span wlHandle type="source" position="right"></span>
 * ```
 */
@Directive({
  selector: '[wlHandle]',
  exportAs: 'wlHandle',
  host: { class: 'wl-handle' },
})
export class WlHandle implements DoCheck, OnDestroy {
  /**
   * Whether edges start or end here.
   *
   * @default 'source'
   */
  readonly type = input<HandleType>(defaults.handleType);

  /**
   * The side of the node, for the direction edges leave in.
   *
   * @default 'top'
   */
  readonly position = input<Position>(defaults.handlePosition);

  /** The id, needed when a node has several handles of one type. An empty one is none, as upstream. */
  readonly id = input<string | null, string | null | undefined>(null, { transform: toHandleId });

  /**
   * Whether the handle can be connected.
   *
   * @default true
   */
  readonly connectable = input(true, { transform: booleanAttribute });

  /**
   * Whether a connection may start here.
   *
   * @default true
   */
  readonly connectableStart = input(true, { transform: booleanAttribute });

  /**
   * Whether a connection may end here.
   *
   * @default true
   */
  readonly connectableEnd = input(true, { transform: booleanAttribute });

  /** Whether a connection with this handle may be made. Asked before the check of the flow. */
  readonly isValidConnection = input<IsValidConnection<Edge>>();

  private readonly flow = inject(FLOW_SERVICES);
  private readonly nodeId = inject(NODE_ID, { optional: true });
  private readonly progress = connectionProgressOf(this.flow);
  private readonly element = inject<ElementRef<Element>>(ElementRef).nativeElement;

  // Made when somebody reads it: the kit writes a handle without it.
  private ownConnection: Signal<HandleConnection> | undefined;

  /** What the handle has to do with the connection the user is making. */
  get connection(): Signal<HandleConnection> {
    return (this.ownConnection ??= computed(() => this.connectionNow(), { equal: shallowEqual }));
  }

  /** Everything that is written to the element, in order. Not a list that grows, which takes room for 17. */
  private writes: readonly ((connection: HandleConnection) => void)[] = [];
  private endWrites: Unregister | undefined;
  /** What was registered, with the values of the inputs then. */
  private known: HandleDescriptor | undefined;
  private side: Position | undefined;
  private unregister: Unregister | undefined;
  /** Ends what does not depend on the inputs. */
  private readonly ends: readonly (Unregister | undefined)[];
  /** The other inputs that the writes read, when they last ran: a bit for each. */
  private flags: number | undefined;

  constructor() {
    const { nodeId } = this;
    if (!nodeId) {
      this.ends = [];
      this.reportMissingNode(this.flow.get(FlowDiagnostics));
      return;
    }
    const part = this.flow
      .get(ElementRegistry)
      .register(this.element, () => ({ kind: 'handle', nodeId: nodeId(), handleId: this.id(), type: this.type() }));
    const changed = (): void => {
      this.changed();
    };
    const follower = followNodeId(nodeId, changed);
    this.ends = [part, follower];
    // The id is not the one of an element of the library.
    if (!follower) {
      effect(() => {
        nodeId();
        untracked(changed);
      });
    }
  }

  /**
   * Registers the handle under its node once the inputs are there, and again when one of them makes it another handle.
   * Not `ngOnChanges`, for which Angular notes every input of every handle.
   */
  ngDoCheck(): void {
    const flags = Number(this.connectable()) + Number(this.connectableStart()) * 2 + Number(this.connectableEnd()) * 4;
    if (this.isKnown() && this.side === this.position() && this.flags === flags) return;
    this.flags = flags;
    this.changed();
  }

  /** Takes the handle out of its node. */
  ngOnDestroy(): void {
    this.endWrites?.();
    for (const end of this.ends) end?.();
    this.unregister?.();
  }

  /**
   * Adds to what is written to the element of the handle: a function that runs when the element is made, and again
   * when an input, the node or the connection the user is making has changed. For a directive or a component on the
   * same element, in its constructor. It costs less than an `effect`, because one pass writes all handles of the flow.
   *
   * @param write - reads the handle and writes to the element. It runs outside of a reactive context.
   */
  alsoWrite(write: (connection: HandleConnection) => void): void {
    this.writes = this.writes.concat(write);
  }

  /** Registers the handle when it is another one, and writes it. */
  private changed(): void {
    this.register(this.nodeId?.());
    this.show();
  }

  /** Writes the element, now and with all others. A handle without a node is under an empty id. */
  private show(): void {
    if (this.writes.length === 0) return;
    this.endWrites?.();
    this.endWrites = this.flow.get(FlowWriter).write('handle', this.nodeId?.() ?? '', () => {
      const connection = this.connectionNow();
      for (const write of this.writes) write(connection);
    });
  }

  private connectionNow(): HandleConnection {
    return getHandleConnectionFlags(this.progress(), {
      nodeId: this.nodeId?.() ?? '',
      handleId: this.id(),
      type: this.type(),
      connectable: this.connectable(),
      connectableStart: this.connectableStart(),
      connectableEnd: this.connectableEnd(),
    });
  }

  /** Whether the handle was registered with this id and type. */
  private isKnown(): boolean {
    return this.known?.id === this.id() && this.known.type === this.type();
  }

  /** Tells the flow which handle the element is, and has the node measured when the handle may be somewhere else. */
  private register(nodeId = ''): void {
    const position = this.position();
    const isSame = this.known?.nodeId === nodeId && this.isKnown();
    if (isSame && this.side === position) return;
    this.side = position;
    // The same handle on another side.
    if (isSame) {
      if (this.nodeId) this.flow.get(FlowMeasurer).request([nodeId]);
      return;
    }
    this.unregister?.();
    this.known = {
      nodeId,
      id: this.id(),
      type: this.type(),
      element: this.element,
      position: this.position,
      connectable: this.connectable,
      connectableStart: this.connectableStart,
      connectableEnd: this.connectableEnd,
      isValidConnection: this.isValidConnection,
    };
    if (this.nodeId) this.unregister = this.flow.get(HandleRegistry).register(this.known);
  }

  private reportMissingNode(diagnostics: FlowDiagnostics): void {
    // Not while the view is made: the application may answer with a write to a signal.
    effect(() => {
      untracked(() => {
        diagnostics.report('010', errorMessages.error010());
      });
    });
  }
}
