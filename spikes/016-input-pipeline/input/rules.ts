/**
 * Every conflict upstream settles with a special case, as data. WP-104 implements these tables.
 * Admission rules are ordered; the first one that matches decides.
 */
import type { FlowOptions } from '../flow/model';
import type { PointerSample } from './types';

export interface RuleInput {
  readonly sample: PointerSample;
  readonly options: FlowOptions;
  readonly selectionKey: boolean;
  readonly panKey: boolean;
}
export interface AdmissionRule {
  readonly id: string;
  readonly accept: boolean;
  when(input: RuleInput): boolean;
}

export function admit(rules: readonly AdmissionRule[], input: RuleInput): AdmissionRule {
  return rules.find((rule) => rule.when(input)) ?? { id: 'default-reject', accept: false, when: () => true };
}

const isMouse = (s: PointerSample) => s.pointerType !== 'touch';
const onElement = (s: PointerSample) => s.target.owner !== null || s.target.part.kind === 'selection';
export const panOnDrag = (i: RuleInput) => (i.panKey ? true : i.options.panOnDrag);
const panButton = (i: RuleInput, button: number) => {
  const pan = panOnDrag(i);
  // As upstream: `true` allows the left and middle buttons only.
  return pan === true ? button <= 1 : pan !== false && pan.includes(button);
};

export const PAN_RULES: readonly AdmissionRule[] = [
  { id: 'selection-key-reserves-drag', accept: false, when: (i) => i.selectionKey },
  {
    id: 'middle-button-pans-over-element',
    accept: true,
    when: (i) => isMouse(i.sample) && i.sample.button === 1 && panButton(i, 1) && onElement(i.sample),
  },
  { id: 'nopan-boundary', accept: false, when: (i) => i.sample.target.boundaries.has('nopan') },
  {
    id: 'touch-pans-while-primary-button-marquees',
    accept: true,
    when: (i) => i.sample.pointerType === 'touch' && panOnDrag(i) !== false,
  },
  {
    id: 'ctrl-drag-is-not-a-pan',
    accept: false,
    when: (i) => i.sample.modifiers.ctrl && !i.panKey,
  },
  { id: 'configured-button-pans', accept: true, when: (i) => panButton(i, i.sample.button) },
];

export const MARQUEE_RULES: readonly AdmissionRule[] = [
  { id: 'primary-button-only', accept: false, when: (i) => i.sample.button !== 0 || !i.sample.isPrimary },
  { id: 'nokey-boundary', accept: false, when: (i) => i.sample.target.boundaries.has('nokey') },
  {
    id: 'touch-pans-while-primary-button-marquees',
    accept: false,
    when: (i) => i.sample.pointerType === 'touch' && panOnDrag(i) !== false && !i.selectionKey,
  },
  { id: 'selection-key-marquees-anywhere', accept: true, when: (i) => i.selectionKey },
  {
    id: 'selection-on-drag-marquees-on-pane',
    accept: true,
    when: (i) => i.options.selectionOnDrag && panOnDrag(i) !== true && i.sample.target.part.kind === 'pane',
  },
];

export const NODE_DRAG_RULES: readonly AdmissionRule[] = [
  { id: 'primary-button-only', accept: false, when: (i) => i.sample.button !== 0 },
  { id: 'nodrag-boundary', accept: false, when: (i) => i.sample.target.boundaries.has('nodrag') },
  // Upstream parity: an input inside a node drags the node unless it carries `nodrag`. The pointer is
  // captured only once the threshold is crossed, so a click still focuses the input.
  { id: 'input-without-nodrag-drags-node', accept: true, when: (i) => i.sample.target.editable },
  { id: 'node-drags', accept: true, when: () => true },
];

/** Rules that are about two gestures or a gesture and a browser event. Implemented by the arbiter. */
export const ARBITRATION_RULES = [
  { id: 'pinch-never-takes-a-connection', by: 'connect.yieldsTo is empty; a second touch does not abort it' },
  { id: 'pinch-takes-pan-and-node-drag', by: "pane-pan and node-drag yield to 'pinch' and keep their result" },
  { id: 'click-after-drag-is-swallowed', by: 'a started session makes the next native click be stopped at the root' },
  { id: 'right-drag-pan-owns-the-context-menu', by: 'contextmenu is prevented when panOnDrag has 2; pane-pan emits it on release without movement' },
  { id: 'wheel-needs-every-running-gesture-alongside', by: "a wheel gesture runs only if each running gesture's alongside has it" },
] as const;
