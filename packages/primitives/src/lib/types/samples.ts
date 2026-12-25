import type {
  HandleType,
  KeySample as KernelKeySample,
  PointerSample as KernelPointerSample,
  SampleTarget,
  WheelSample as KernelWheelSample,
} from '@wireloom/kernel';

/** An area that opts out of one kind of interaction. */
export type InteractionBoundary = 'nodrag' | 'nopan' | 'nowheel' | 'nokey';

/** What an element of a flow is. A plugin may register a kind of its own with `custom`. */
export type FlowPart =
  | {
      /** A surface that exists once per flow, or nothing registered (`root`). */
      readonly kind: 'root' | 'pane' | 'nodes-selection' | 'panel' | 'minimap';
    }
  | {
      /** A node, an edge, or the drag handle of a node. */
      readonly kind: 'node' | 'edge' | 'drag-handle';
      /** The id of the node or edge. */
      readonly id: string;
    }
  | {
      /** A handle. */
      readonly kind: 'handle';
      /** The node the handle belongs to. */
      readonly nodeId: string;
      /** The id of the handle, `null` for a handle without one. */
      readonly handleId: string | null;
      /** Whether edges start or end here. */
      readonly type: HandleType;
    }
  | {
      /** The area at one end of an edge that starts a reconnection. */
      readonly kind: 'reconnect-anchor';
      /** The edge. */
      readonly edgeId: string;
      /** The end of the edge that moves. */
      readonly type: HandleType;
      /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
      readonly dragThreshold?: number | undefined;
    }
  | {
      /** A control that resizes a node. */
      readonly kind: 'resize-control';
      /** The node that is resized. */
      readonly nodeId: string;
      /** The side or corner of the control. */
      readonly position: string;
    }
  | {
      /** A part a plugin defines. */
      readonly kind: 'custom';
      /** The name of the part, with the prefix of the plugin. */
      readonly name: string;
      /** The node or edge it belongs to, if any. */
      readonly id?: string | undefined;
      /** Whether `id` is an edge that a click on the part selects, as a click on the edge does. `false` by default. */
      readonly selectsEdge?: boolean | undefined;
    };

/** The kinds of {@link FlowPart}. */
export type FlowPartKind = FlowPart['kind'];

/**
 * What a sample hit, resolved through the `ElementRegistry`. It is also a `SampleTarget`, so a
 * sample can be handed to a session of the kernel as it is.
 */
export interface FlowTarget extends SampleTarget {
  /** The innermost registered part. `root` when nothing else is registered there. */
  readonly part: FlowPart;
  /** The node or edge the part belongs to, or `null`. */
  readonly owner: {
    /** Whether it is a node or an edge. */
    readonly kind: 'node' | 'edge';
    /** Its id. */
    readonly id: string;
  } | null;
  /** The boundaries between the hit element and the root of the flow. */
  readonly boundaries: ReadonlySet<InteractionBoundary>;
  /** Whether a registered drag handle lies between the hit element and its node. */
  readonly inDragHandle: boolean;
  /** Whether the element takes text: an input, a select, a text area or an editable element. */
  readonly editable: boolean;
  /**
   * Whether an element between the hit element and its node matches a selector. It exists for the
   * node field `dragHandle`, which is a selector upstream.
   *
   * @param selector - a CSS selector the application wrote
   */
  matches(selector: string): boolean;
}

/** A pointer that went down, moved, came up or was taken away. */
export interface PointerSample extends Omit<KernelPointerSample, 'target'> {
  /** What happened. */
  readonly type: 'down' | 'move' | 'up' | 'cancel';
  /** Whether this is the first finger of a touch; always true for a mouse. */
  readonly isPrimary: boolean;
  /** What the pointer hit. While a gesture owns the pointer this is what is under it, not the captured element. */
  readonly target: FlowTarget;
  /** The native event, for the payload of an output. A sample driver makes one without coordinates. */
  readonly event: MouseEvent;
  /** Prevents what the browser would do. */
  preventDefault(): void;
}

/** A turn of the wheel, or a pinch on a trackpad. */
export interface WheelSample extends Omit<KernelWheelSample, 'target'> {
  /** What the pointer is over. */
  readonly target: FlowTarget;
  /** The native event, for the payload of an output. */
  readonly event: WheelEvent;
  /** Prevents the page from scrolling. */
  preventDefault(): void;
}

/** A key that went down or came up. */
export interface KeySample extends KernelKeySample {
  /** What has the focus, or `null` when the key press came from outside the flow. */
  readonly target: FlowTarget | null;
  /** Whether the focus is in a text field or behind the boundary `nokey`. */
  readonly inInput: boolean;
  /** The native event. */
  readonly event: KeyboardEvent;
  /** Prevents what the browser would do. */
  preventDefault(): void;
}

/** The focus went to an element of the flow. */
export interface FocusSample {
  /** What has the focus now. */
  readonly target: FlowTarget;
  /** Whether the user got there with the keyboard, as `:focus-visible` decides it. */
  readonly fromKeyboard: boolean;
  /** The native event. */
  readonly event: FocusEvent;
}

/** What a user did with a part that is not a gesture. */
export type TargetEventType = 'click' | 'double-click' | 'context-menu' | 'enter' | 'move' | 'leave';

/**
 * A notification about a part of the flow. The outputs `(nodeClick)`, `(edgeMouseEnter)`,
 * `(paneContextMenu)` and the others are made from these. A click that ends a drag is not reported.
 */
export interface TargetEvent {
  /** What happened. */
  readonly type: TargetEventType;
  /** The part it happened to: the node, edge, pane or custom part the subscriber asked for. */
  readonly part: FlowPart;
  /** What the pointer hit, inside that part. */
  readonly target: FlowTarget;
  /** The native event, for the payload of an output. */
  readonly event: MouseEvent;
}
