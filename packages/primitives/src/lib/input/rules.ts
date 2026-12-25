/*
 * Who may ask for a press. Upstream settles these conflicts with special cases in the filters of
 * d3-zoom and d3-drag and in the pane of each framework; here they are data (ADR-0025, point 6).
 *
 * A table belongs to the name of a gesture and is ordered: the first rule that matches decides
 * whether the gesture is asked. It holds for a gesture that replaces a built-in one too, so the
 * replacement gets the same presses. A gesture with a name of its own has no table.
 *
 * Ported from packages/system/src/xypanzoom/filter.ts, packages/system/src/xydrag/XYDrag.ts and
 * packages/react/src/container/Pane/index.tsx of xyflow at 510a0c407862.
 */
import type { BuiltInGesture, FlowOptionValues, PointerSample } from '../types';

declare const ngDevMode: unknown;

/** What a rule can look at. */
export interface PressInput {
  readonly sample: PointerSample;
  readonly options: Pick<FlowOptionValues, 'panOnDrag' | 'selectionOnDrag'>;
  /** Whether the key that draws a selection rectangle is held. */
  readonly selectionKey: boolean;
  /** Whether the key that lets a drag move the viewport is held. */
  readonly panKey: boolean;
}

/** One rule. */
export interface PressRule {
  /** What decides, for the trace of a press. Only a development build has a trace, so only that has the texts. */
  readonly id: string;
  readonly accept: boolean;
  readonly when: (input: PressInput) => boolean;
}

const isTouch = ({ sample }: PressInput): boolean => sample.pointerType === 'touch';
const onElement = ({ sample: { target } }: PressInput): boolean =>
  target.owner !== null || target.part.kind === 'nodes-selection';
// The root counts as well: it is hit where a flow without a pane has nothing else.
const onPane = ({ sample: { target } }: PressInput): boolean => ['pane', 'root'].includes(target.part.kind);
const panOnDrag = ({ options, panKey }: PressInput): boolean | readonly number[] => panKey || options.panOnDrag;
const panButton = (input: PressInput): boolean => {
  const pan = panOnDrag(input);
  const { button } = input.sample;
  // As upstream: `true` stands for the left and the middle button.
  return typeof pan === 'boolean' ? pan && button <= 1 : pan.includes(button);
};
const drawsOnDrag = (input: PressInput): boolean =>
  input.options.selectionOnDrag && panOnDrag(input) !== true && onPane(input);
const otherwise = (): boolean => true;

const touchPans: Omit<PressRule, 'accept'> = {
  id: ngDevMode ? 'touch-pans-while-the-primary-button-is-reserved-for-the-marquee' : '',
  when: (input) => isTouch(input) && panOnDrag(input) !== false && !input.selectionKey,
};
const primaryButton: PressRule = {
  id: ngDevMode ? 'primary-button-only' : '',
  accept: false,
  when: ({ sample }) => sample.button !== 0,
};

const panRules: readonly PressRule[] = [
  { id: ngDevMode ? 'selection-key-reserves-the-drag' : '', accept: false, when: ({ selectionKey }) => selectionKey },
  {
    id: ngDevMode ? 'middle-button-pans-over-an-element' : '',
    accept: true,
    when: (input) => !isTouch(input) && input.sample.button === 1 && panButton(input) && onElement(input),
  },
  { id: ngDevMode ? 'nopan-boundary' : '', accept: false, when: ({ sample }) => sample.target.boundaries.has('nopan') },
  {
    id: ngDevMode ? 'control-drag-is-not-a-pan' : '',
    accept: false,
    when: ({ sample, panKey }) => sample.modifiers.control && !panKey,
  },
  { ...touchPans, accept: true },
  {
    id: ngDevMode ? 'selection-on-drag-reserves-the-primary-button' : '',
    accept: false,
    when: (input) => input.sample.button === 0 && drawsOnDrag(input),
  },
  {
    id: ngDevMode ? 'a-configured-button-pans' : '',
    accept: true,
    when: (input) => !isTouch(input) && panButton(input),
  },
];

const marqueeRules: readonly PressRule[] = [
  primaryButton,
  { id: ngDevMode ? 'primary-pointer-only' : '', accept: false, when: ({ sample }) => !sample.isPrimary },
  { id: ngDevMode ? 'nokey-boundary' : '', accept: false, when: ({ sample }) => sample.target.boundaries.has('nokey') },
  { ...touchPans, accept: false },
  {
    id: ngDevMode ? 'selection-key-draws-a-marquee-anywhere' : '',
    accept: true,
    when: ({ selectionKey }) => selectionKey,
  },
  {
    id: ngDevMode ? 'selection-on-drag-draws-a-marquee-on-the-pane' : '',
    accept: true,
    when: drawsOnDrag,
  },
];

const nodeDragRules: readonly PressRule[] = [
  primaryButton,
  {
    id: ngDevMode ? 'nodrag-boundary' : '',
    accept: false,
    when: ({ sample }) => sample.target.boundaries.has('nodrag'),
  },
  // As upstream. The pointer is captured when the drag starts, so a click still focuses the input.
  {
    id: ngDevMode ? 'an-input-without-nodrag-drags-its-node' : '',
    accept: true,
    when: ({ sample }) => sample.target.editable,
  },
  { id: ngDevMode ? 'a-node-is-dragged' : '', accept: true, when: otherwise },
];

/** The table of each gesture that has one. */
export const pressRules: Readonly<Partial<Record<BuiltInGesture, readonly PressRule[]>>> = {
  'pane-pan': panRules,
  marquee: marqueeRules,
  'node-drag': nodeDragRules,
  'selection-drag': nodeDragRules,
};

const refused: PressRule = { id: ngDevMode ? 'nothing-allows-it' : '', accept: false, when: otherwise };
const free: PressRule = { id: ngDevMode ? 'no-table' : '', accept: true, when: otherwise };

/** The rule that decides whether a gesture is asked for a press. */
export function decidePress(gesture: string, input: PressInput): PressRule {
  const table = (pressRules as Readonly<Record<string, readonly PressRule[] | undefined>>)[gesture];
  return table ? (table.find((rule) => rule.when(input)) ?? refused) : free;
}

/**
 * The gestures whose subject is the canvas and not what was pressed. A press or a wheel over a panel
 * or the minimap never reaches them, and they go on when the element under the press goes.
 */
export const canvasGestures: ReadonlySet<string> = new Set<BuiltInGesture>([
  'pinch',
  'marquee',
  'pane-pan',
  'wheel-pan',
  'wheel-zoom',
  'double-click-zoom',
]);
