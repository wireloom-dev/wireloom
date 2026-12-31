import { InjectionToken, inject } from '@angular/core';
import type { PartInputs, PartInputsSource } from '@wireloom/core';
import { FlowOptions } from '@wireloom/primitives';
import type { FlowSettings } from './flow-settings';

/** The settings of the flow for the parts that are added to it. */
export const FLOW_SETTINGS: InjectionToken<FlowSettings> = new InjectionToken<FlowSettings>('wireloom flow settings');
/** Whether a part was added by an agent and not by the application. */
export const ADDED_PART: InjectionToken<boolean> = new InjectionToken<boolean>('wireloom added part');

/** By the options of the flow, which each flow has once. */
const settings = new WeakMap<FlowOptions, FlowSettings>();

/** Makes the settings known to what is inside the flow. */
export function setSettingsOf(options: FlowOptions, value: FlowSettings): void {
  settings.set(options, value);
}

/** The settings of the flow around the caller. */
export function findSettings(): FlowSettings | undefined {
  const options = inject(FlowOptions, { optional: true });
  return options ? settings.get(options) : undefined;
}

/** Gives the parts of a flow what was set. */
export const partInputs: PartInputsSource = <Inputs extends object>(
  part: Parameters<PartInputsSource>[0],
  inputs: Inputs,
): PartInputs<Inputs> => findSettings()?.mount(part, inputs, inject(ADDED_PART, { optional: true }) ?? false) ?? inputs;
