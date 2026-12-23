import type { XYPosition } from './geometry.js';
import type { HandleType } from './handles.js';

/** The modifier keys held while an input happened. */
export type ModifierKeys = Readonly<{ shift: boolean; control: boolean; alt: boolean; meta: boolean }>;

/** The handle an input hit. */
export type HandleRef = Readonly<{ nodeId: string; handleId: string | null; type: HandleType }>;

/** What an input hit, resolved by the runtime. A session never looks at an element. */
export type SampleTarget = Readonly<{
  nodeId?: string;
  edgeId?: string;
  handle?: HandleRef;
  /** The boundaries between the hit part and the flow. */
  noDrag?: boolean;
  noPan?: boolean;
  noWheel?: boolean;
  noKey?: boolean;
}>;

/** What every sample carries. */
export type SampleBase = Readonly<{
  /** Position relative to the browser viewport. */
  client: Readonly<XYPosition>;
  /** Position relative to the flow container, in screen pixels. */
  container: Readonly<XYPosition>;
  /** Position in flow coordinates. */
  flow: Readonly<XYPosition>;
  modifiers: ModifierKeys;
  /** Milliseconds from the clock of the flow. */
  time: number;
  target: SampleTarget;
}>;

/** A pointer went down, moved or went up. */
export type PointerSample = SampleBase &
  Readonly<{
    kind: 'pointer';
    pointerId: number;
    pointerType: 'mouse' | 'pen' | 'touch';
    button: number;
    buttons: number;
  }>;

/** A wheel turned. */
export type WheelSample = SampleBase & Readonly<{ kind: 'wheel'; deltaX: number; deltaY: number; deltaMode: number }>;

/** A key went down or up. */
export type KeySample = Readonly<{
  kind: 'key';
  key: string;
  code: string;
  down: boolean;
  repeat: boolean;
  modifiers: ModifierKeys;
  time: number;
}>;

/** Any input a session can take. */
export type InputSample = PointerSample | WheelSample | KeySample;
