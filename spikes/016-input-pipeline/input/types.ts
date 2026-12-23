/** Contracts proposed for WP-001. See docs/adr/proposed/WP-016-input-pipeline.md. */
import type { Signal } from '@angular/core';
import type { FlowModel } from '../flow/model';
import type { FlowClock } from './clock';

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Modifiers {
  readonly shift: boolean;
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly alt: boolean;
}
export type PointerKind = 'mouse' | 'touch' | 'pen';
export type Boundary = 'nodrag' | 'nopan' | 'nowheel' | 'nokey';
export type PartRef =
  | { readonly kind: 'pane' | 'selection' | 'dragHandle' | 'other' }
  | { readonly kind: 'node' | 'edge'; readonly id: string }
  | { readonly kind: 'handle'; readonly nodeId: string; readonly handleId: string | null; readonly type: 'source' | 'target' };

/** What a sample hit, resolved through the ElementRegistry. */
export interface Target {
  /** Innermost registered part. */
  readonly part: PartRef;
  /** The node or edge the part belongs to. */
  readonly owner: { readonly kind: 'node' | 'edge'; readonly id: string } | null;
  readonly boundaries: ReadonlySet<Boundary>;
  /** A registered drag handle lies between the hit element and its node. */
  readonly inDragHandle: boolean;
  /** Text input, select, textarea or contenteditable. */
  readonly editable: boolean;
  /** Whether an element between the hit element and its node matches a user's `dragHandle` selector. */
  matches(selector: string): boolean;
}

export interface PointerSample {
  readonly type: 'down' | 'move' | 'up' | 'cancel';
  readonly pointerId: number;
  readonly pointerType: PointerKind;
  readonly button: number;
  readonly buttons: number;
  readonly isPrimary: boolean;
  readonly modifiers: Modifiers;
  readonly time: number;
  readonly client: Point;
  /** Relative to the flow root, corrected for the scale of transformed ancestors. */
  readonly container: Point;
  readonly flow: Point;
  readonly target: Target;
  preventDefault(): void;
}
export interface WheelSample {
  readonly deltaX: number;
  readonly deltaY: number;
  readonly deltaMode: number;
  readonly modifiers: Modifiers;
  readonly container: Point;
  readonly target: Target;
  preventDefault(): void;
}
export interface KeySample {
  readonly type: 'down' | 'up';
  readonly key: string;
  readonly code: string;
  readonly modifiers: Modifiers;
  readonly repeat: boolean;
  /** Focus is in a text field or a `nokey` boundary. */
  readonly inInput: boolean;
  /** Null when the event came from outside the flow. */
  readonly target: Target | null;
  preventDefault(): void;
}

export interface ElementRegistry {
  register(element: Element, part: PartRef | { readonly kind: 'boundary'; readonly boundary: Boundary }): () => void;
  /** `path` is `event.composedPath()`, innermost first; resolution stops at `root`. */
  resolve(path: readonly EventTarget[], root: Element): Target;
}

export interface GestureContext {
  readonly flow: FlowModel;
  readonly clock: FlowClock;
  /** Pointers that are down, including the one of the current sample. */
  readonly pointers: readonly PointerSample[];
  readonly running: readonly { readonly name: string; readonly pointers: readonly number[] }[];
}
export interface GestureSession {
  move(sample: PointerSample): void;
  end(sample: PointerSample): void;
  /** Aborted: `pointercancel`, lost capture, destroy. */
  cancel(): void;
  /** Another gesture takes the pointer: keep what has been done. Defaults to `cancel`. */
  yield?(): void;
}
export interface GestureClaim {
  /** Absent: the claim is immediate. Distance in client pixels (strictly greater), duration in ms. */
  readonly threshold?: { readonly distance?: number; readonly duration?: number };
  /** Further pointers the claim takes over (pinch). */
  readonly adopt?: readonly number[];
  start?(sample: PointerSample): GestureSession;
  /** The pointer was released before any threshold was crossed. */
  click?(sample: PointerSample): void;
}
export interface FlowGesture {
  readonly name: string;
  /** Higher wins. */
  readonly priority: number;
  /** Gestures that may run beside this one. */
  readonly alongside: readonly string[] | '*';
  /** Gestures that may take this one's pointer while it runs. */
  readonly yieldsTo?: readonly string[];
  recognize?(sample: PointerSample, context: GestureContext): GestureClaim | null;
  /** Returns true when the sample is consumed. */
  wheel?(sample: WheelSample, context: GestureContext): boolean;
}

export interface InteractionState {
  /** Names of the gestures whose sessions run. */
  readonly active: Signal<readonly string[]>;
  readonly pointerDown: Signal<boolean>;
  readonly dragging: Signal<boolean>;
  readonly connecting: Signal<boolean>;
  readonly selecting: Signal<boolean>;
  /** Never true for touch, as upstream. */
  readonly panning: Signal<boolean>;
}

export interface InputPipeline {
  /** Browser only. Returns the function that removes every listener and cancels sessions. */
  attach(root: HTMLElement): () => void;
}
