import {
  DestroyRef,
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  untracked,
  type OnChanges,
  type OnInit,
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
import {
  ConnectionState,
  ElementRegistry,
  FlowDiagnostics,
  FlowMeasurer,
  FlowOptions,
  HandleRegistry,
} from '../contracts';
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
export class WlHandle implements OnInit, OnChanges {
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
  readonly id = input<string | null, string | null | undefined>(null, {
    transform: (id) => (id === '' ? null : (id ?? null)),
  });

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
  private readonly progress = connectionProgressOf(this.flow.get(ConnectionState), this.flow.get(FlowOptions));

  /** What the handle has to do with the connection the user is making. */
  readonly connection: Signal<HandleConnection> = computed(
    () => {
      const progress = this.progress();
      const connectionIndicator = this.connectable() && this.connectableStart();
      // Most of the time there is no connection, and then it does not matter which handle this is.
      if (!progress.connection.inProgress && !progress.clickStart) {
        return {
          connectingFrom: false,
          connectingTo: false,
          valid: false,
          clickConnecting: false,
          connectionIndicator,
        };
      }
      return getHandleConnectionFlags(progress, {
        nodeId: this.nodeId?.() ?? '',
        handleId: this.id(),
        type: this.type(),
        connectable: this.connectable(),
        connectableStart: this.connectableStart(),
        connectableEnd: this.connectableEnd(),
      });
    },
    { equal: shallowEqual },
  );

  /** Registers the handle when it is another one, and has the node measured when it is on another side. */
  private update: (() => void) | undefined;

  constructor() {
    if (this.nodeId) this.follow(this.nodeId);
    else this.reportMissingNode(this.flow.get(FlowDiagnostics));
  }

  /** Registers the handle under its node, once the inputs are there. */
  ngOnInit(): void {
    this.update?.();
  }

  /** Registers it again when an input makes it another handle. */
  ngOnChanges(): void {
    this.update?.();
  }

  /** Tells the flow what the element is, and has the node measured when the handle may be somewhere else. */
  private follow(nodeId: Signal<string>): void {
    const { nativeElement: element } = inject<ElementRef<Element>>(ElementRef);
    const destroyRef = inject(DestroyRef);
    const handles = this.flow.get(HandleRegistry);
    const measurer = this.flow.get(FlowMeasurer);
    destroyRef.onDestroy(
      this.flow.get(ElementRegistry).register(element, () => ({
        kind: 'handle',
        nodeId: nodeId(),
        handleId: this.id(),
        type: this.type(),
      })),
    );

    let known: HandleDescriptor | undefined;
    let side: Position | undefined;
    let unregister: Unregister | undefined;
    this.update = () => {
      const node = nodeId();
      const id = this.id();
      const type = this.type();
      const position = this.position();
      const isSame = known?.nodeId === node && known.id === id && known.type === type;
      if (isSame && side === position) return;
      side = position;
      // The same handle on another side.
      if (isSame) {
        measurer.request([node]);
        return;
      }
      unregister?.();
      known = {
        nodeId: node,
        id,
        type,
        element,
        position: this.position,
        connectable: this.connectable,
        connectableStart: this.connectableStart,
        connectableEnd: this.connectableEnd,
        isValidConnection: this.isValidConnection,
      };
      unregister = handles.register(known);
    };
    const end = followNodeId(nodeId, () => {
      this.update?.();
    });
    // The id is not the one of an element of the library.
    if (!end) {
      effect(() => {
        nodeId();
        untracked(() => this.update?.());
      });
    }
    destroyRef.onDestroy(() => {
      end?.();
      unregister?.();
    });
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
