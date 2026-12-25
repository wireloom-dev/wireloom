// One test per rule of ADR-0025. The kernel and the arbiter take these tables as they are.
import { canPanZoom, defaults } from '@wireloom/kernel';
import { targetOf } from '../testing-internal';
import type { PointerSample } from '../types';
import { decidePress, pressRules, type PressInput } from './rules';

type Options = Partial<PressInput['options']>;

const node = targetOf({ kind: 'node', id: 'a' });
const marked = targetOf({ kind: 'node', id: 'a' }, { boundaries: ['nodrag', 'nopan', 'nokey'] });
const pane = targetOf({ kind: 'pane' });
const selection = targetOf({ kind: 'nodes-selection' }, { boundaries: ['nopan'] });

const input = (
  sample: Partial<PointerSample> = {},
  options: Options = {},
  keys: { selectionKey?: boolean; panKey?: boolean } = {},
): PressInput => ({
  sample: {
    pointerType: 'mouse',
    button: 0,
    isPrimary: true,
    modifiers: { shift: false, control: false, alt: false, meta: false },
    target: pane,
    ...sample,
  } as PointerSample,
  options: { panOnDrag: true, selectionOnDrag: false, ...options },
  selectionKey: false,
  panKey: false,
  ...keys,
});
const control = { modifiers: { shift: false, control: true, alt: false, meta: false } };
const finger = { pointerType: 'touch' } as const;
const reserved = { panOnDrag: [1, 2], selectionOnDrag: true };

const cases: readonly (readonly [gesture: string, input: PressInput, rule: string, accept: boolean])[] = [
  ['pane-pan', input(), 'a-configured-button-pans', true],
  ['pane-pan', input({ target: node }), 'a-configured-button-pans', true],
  ['pane-pan', input({ button: 1 }), 'a-configured-button-pans', true],
  ['pane-pan', input({ button: 2 }), 'nothing-allows-it', false],
  ['pane-pan', input({ button: 2 }, { panOnDrag: [2] }), 'a-configured-button-pans', true],
  ['pane-pan', input({}, { panOnDrag: false }), 'nothing-allows-it', false],
  ['pane-pan', input({}, { panOnDrag: false }, { panKey: true }), 'a-configured-button-pans', true],
  ['pane-pan', input({}, {}, { selectionKey: true }), 'selection-key-reserves-the-drag', false],
  ['pane-pan', input({ button: 1, target: marked }), 'middle-button-pans-over-an-element', true],
  ['pane-pan', input({ button: 1, target: selection }), 'middle-button-pans-over-an-element', true],
  ['pane-pan', input({ button: 1, target: marked }, { panOnDrag: [0] }), 'nopan-boundary', false],
  ['pane-pan', input({ target: marked }), 'nopan-boundary', false],
  ['pane-pan', input(control), 'control-drag-is-not-a-pan', false],
  ['pane-pan', input(control, {}, { panKey: true }), 'a-configured-button-pans', true],
  ['pane-pan', input(finger, reserved), 'touch-pans-while-the-primary-button-is-reserved-for-the-marquee', true],
  [
    'pane-pan',
    input({}, { panOnDrag: [0], selectionOnDrag: true }),
    'selection-on-drag-reserves-the-primary-button',
    false,
  ],
  ['pane-pan', input(finger, { panOnDrag: false }), 'nothing-allows-it', false],
  ['marquee', input(finger, reserved), 'touch-pans-while-the-primary-button-is-reserved-for-the-marquee', false],
  ['marquee', input(finger, reserved, { selectionKey: true }), 'selection-key-draws-a-marquee-anywhere', true],
  ['marquee', input({}, reserved), 'selection-on-drag-draws-a-marquee-on-the-pane', true],
  ['marquee', input({ target: node }, reserved), 'nothing-allows-it', false],
  ['marquee', input({}, { selectionOnDrag: true }), 'nothing-allows-it', false],
  ['marquee', input({ target: node }, {}, { selectionKey: true }), 'selection-key-draws-a-marquee-anywhere', true],
  ['marquee', input({ target: marked }, {}, { selectionKey: true }), 'nokey-boundary', false],
  ['marquee', input({ isPrimary: false }, reserved), 'primary-pointer-only', false],
  ['marquee', input({ button: 1 }, reserved), 'primary-button-only', false],
  ['node-drag', input({ target: node }), 'a-node-is-dragged', true],
  ['node-drag', input({ target: node, button: 1 }), 'primary-button-only', false],
  ['node-drag', input({ target: marked }), 'nodrag-boundary', false],
  [
    'node-drag',
    input({ target: targetOf({ kind: 'node', id: 'a' }, { editable: true }) }),
    'an-input-without-nodrag-drags-its-node',
    true,
  ],
  ['selection-drag', input({ target: selection }), 'a-node-is-dragged', true],
  ['lasso', input({ button: 4 }), 'no-table', true],
];

/** The same question to the session that pans. */
const kernelPans = ({ sample, options, selectionKey, panKey }: PressInput): boolean =>
  canPanZoom(
    {
      type: sample.pointerType === 'touch' ? 'touch' : 'mouse',
      button: sample.button,
      control: sample.modifiers.control,
      touches: sample.pointerType === 'touch' ? 1 : 0,
    },
    {
      noPan: sample.target.boundaries.has('nopan'),
      noWheel: false,
      nodeLike: sample.target.part.kind !== 'pane',
    },
    {
      ...defaults,
      panOnDrag: options.panOnDrag,
      selectionKeyPressed: selectionKey,
      panActivationKeyPressed: panKey,
      zoomActivationKeyPressed: false,
    },
    { userSelectionActive: false, connectionInProgress: false },
  ) === 'accept';

describe('who may ask for a press', () => {
  it.each(cases)('%s %#: %o', (gesture, press, rule, accept) => {
    expect(decidePress(gesture, press)).toMatchObject({ id: rule, accept });
  });

  it('has a test for every rule', () => {
    const tested = new Set(cases.map(([gesture, , rule]) => `${gesture} ${rule}`));
    const rules = ['pane-pan', 'marquee', 'node-drag'].flatMap((gesture) =>
      (pressRules as Record<string, readonly { id: string }[]>)[gesture]?.map(({ id }) => `${gesture} ${id}`),
    );
    expect(rules.filter((rule) => !tested.has(rule ?? ''))).toEqual([]);
  });

  it('decides the same in a production build, which has no text of a rule', async () => {
    vi.resetModules();
    vi.stubGlobal('ngDevMode', false);
    try {
      const production = await import('./rules');
      for (const [gesture, press, , accept] of cases) {
        expect(production.decidePress(gesture, press)).toMatchObject({ id: '', accept });
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('never gives a pan and a marquee the same press, and pans exactly when the kernel would', () => {
    for (const button of [0, 1, 2])
      for (const pointerType of ['mouse', 'touch', 'pen'] as const)
        for (const target of [pane, node, marked, selection])
          for (const panOnDrag of [true, false, [0], [1, 2]])
            for (const selectionOnDrag of [true, false])
              for (const selectionKey of [true, false])
                for (const panKey of [true, false])
                  for (const held of [{}, control]) {
                    // A finger has no other button.
                    if (pointerType === 'touch' && button > 0) continue;
                    const keys = { selectionKey, panKey };
                    const press = input({ button, pointerType, target, ...held }, { panOnDrag, selectionOnDrag }, keys);
                    const [pan, marquee] = [decidePress('pane-pan', press), decidePress('marquee', press)];
                    expect(pan.accept && marquee.accept).toBe(false);
                    if (pan.id === 'selection-on-drag-reserves-the-primary-button') continue;
                    expect([press, pan.accept]).toEqual([press, kernelPans(press)]);
                  }
  });
});
