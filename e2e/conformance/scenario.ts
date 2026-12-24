import type { Call } from '../../apps/reference/src/shared/calls';
import type { PageName } from '../../apps/reference/src/shared/pages';
import type { Settings, XY } from '../../apps/reference/src/shared/settings';

/** The names of keys, as Playwright has them: `Shift`, `Control`, `ArrowRight`, `a`. */
export type Key = string;

/**
 * A place somebody points at. A place on an element is looked up on the React Flow page when the step begins, and both
 * pages get the same coordinates. `by` is an offset from its middle in pixels.
 */
export type Place =
  /** A point of the page. */
  | { readonly x: number; readonly y: number }
  | { readonly node: string; readonly by?: readonly [number, number] }
  | {
      readonly handle: string;
      readonly type: 'source' | 'target';
      readonly id?: string;
      readonly by?: readonly [number, number];
    }
  /** The middle of the line of an edge. */
  | { readonly edge: string; readonly by?: readonly [number, number] }
  /** Where an edge is picked up to connect it elsewhere. */
  | { readonly anchor: string; readonly end: 'source' | 'target'; readonly by?: readonly [number, number] }
  | { readonly resize: string; readonly control: string; readonly by?: readonly [number, number] }
  | {
      readonly part: 'minimap' | 'selection' | 'zoomin' | 'zoomout' | 'fitview';
      readonly by?: readonly [number, number];
    }
  /** From the place before in the path. */
  | { readonly move: readonly [number, number] };

/** One thing somebody does. */
export type Step =
  /** Presses at the first place, moves through the others and lets go at the last. One place alone is a click. */
  | {
      readonly kind: 'pointer';
      readonly path: readonly Place[];
      /** How many movements lead to each place. */
      readonly moves?: number;
      /** How many frames the pointer rests at the last place before it goes up. */
      readonly rest?: number;
      readonly button?: 'left' | 'middle' | 'right';
      /** 2 for a double click, 0 for a pointer that only moves. */
      readonly clicks?: 0 | 1 | 2;
      /** Keys that are down meanwhile. */
      readonly holding?: readonly Key[];
    }
  | {
      readonly kind: 'wheel';
      readonly at: Place;
      /** Each one is an event. */
      readonly turns: readonly (readonly [number, number])[];
      readonly holding?: readonly Key[];
      /** What a touchpad sends for two fingers that spread: a wheel event with the control key, without the key. */
      readonly pinch?: boolean;
    }
  /** Two fingers on a touch screen, from one distance to another around a point. */
  | {
      readonly kind: 'pinch';
      readonly at: Place;
      readonly from: number;
      readonly to: number;
      readonly by?: readonly [number, number];
    }
  /** Keys one after the other; `Shift+ArrowUp` is a chord. */
  | { readonly kind: 'keys'; readonly press: readonly Key[] }
  | { readonly kind: 'viewport'; readonly width: number; readonly height: number }
  | { readonly kind: 'options'; readonly settings: Settings }
  /** The application calls a method of the flow. */
  | { readonly kind: 'call'; readonly call: Call };

export interface Scenario {
  readonly name: string;
  readonly page: PageName;
  /** Over those of the page. */
  readonly settings?: Settings;
  readonly steps: readonly Step[];
  /**
   * A step whose place is not there is left out, and one outside of the window begins at its border. For a scenario
   * nobody wrote: an earlier step may have deleted a node or moved it away.
   */
  readonly lenient?: boolean;
}

/** What reaches a browser: a scenario with every place looked up. This is what a recording has. */
export type Input =
  | { readonly type: 'move'; readonly x: number; readonly y: number }
  | {
      readonly type: 'down' | 'up';
      readonly x: number;
      readonly y: number;
      readonly button: 'left' | 'middle' | 'right';
      readonly clicks: number;
    }
  | {
      readonly type: 'wheel';
      readonly x: number;
      readonly y: number;
      readonly dx: number;
      readonly dy: number;
      readonly pinch: boolean;
    }
  | { readonly type: 'touch'; readonly points: readonly XY[] }
  | { readonly type: 'keydown' | 'keyup'; readonly key: Key }
  | { readonly type: 'viewport'; readonly width: number; readonly height: number }
  | { readonly type: 'options'; readonly settings: Settings }
  | { readonly type: 'call'; readonly call: Call }
  /** Nothing happens for some frames of 16 milliseconds. */
  | { readonly type: 'rest'; readonly frames: number };

/** Whether a scenario needs a touch screen. */
export const needsTouch = ({ steps }: Scenario): boolean => steps.some(({ kind }) => kind === 'pinch');
