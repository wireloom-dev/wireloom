import { InjectionToken, inject, type Signal } from '@angular/core';

/**
 * A component beside the nodes and edges whose inputs somebody may set while the flow runs.
 *
 * @internal
 */
export type CanvasPart = 'background' | 'minimap' | 'controls';

/**
 * The inputs of a part, and whether it is hidden.
 *
 * @internal
 */
export type PartInputs<Inputs> = { readonly [Name in keyof Inputs]: Inputs[Name] } & {
  readonly hidden?: Signal<boolean>;
};

/**
 * Gives a part other values than its inputs have. It runs in the injection context of the part, before its inputs are
 * set, so it reads them only inside a signal.
 *
 * @param part - which part it is
 * @param inputs - the part, with a signal per input
 * @returns signals by the same names
 *
 * @internal
 */
export type PartInputsSource = <Inputs extends object>(part: CanvasPart, inputs: Inputs) => PartInputs<Inputs>;

/**
 * What gives the parts of a flow their values. Without it they have those of their inputs.
 *
 * @internal
 */
export const PART_INPUTS: InjectionToken<PartInputsSource> = new InjectionToken<PartInputsSource>(
  'wireloom part inputs',
);

/**
 * The values a part has to show: those of its inputs, unless {@link PART_INPUTS} has others.
 *
 * @param part - which part it is
 * @param inputs - the part
 *
 * @internal
 */
export function injectPartInputs<Inputs extends object>(part: CanvasPart, inputs: Inputs): PartInputs<Inputs> {
  return inject(PART_INPUTS, { optional: true })?.(part, inputs) ?? inputs;
}
