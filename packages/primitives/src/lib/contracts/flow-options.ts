import type { Signal } from '@angular/core';
import type { FlowOptionName, FlowOptionSource, FlowOptionValues, InteractivityOption, Unregister } from '../types';

/**
 * The options of a flow, one signal each.
 *
 * - **Invariant.** A value comes from the input when it is set, else from the nearest
 *   `withDefaults()` that names the option, else from the table of defaults. It is never
 *   `undefined` unless the type of the option says so.
 * - **Updates.** With the input, at the end of the change detection that sets it. Read an option
 *   when you need it and do not keep its value: changing one must not re-create anything.
 * - **Server.** The same as in the browser.
 */
export abstract class FlowOptions {
  /**
   * One option.
   *
   * @param name - the option
   * @returns its signal; the same one for the same name
   */
  abstract get<Name extends FlowOptionName>(name: Name): Signal<FlowOptionValues[Name]>;

  /**
   * Feeds options from inputs. `wlFlow` calls it with itself, and so does a component that has
   * inputs for more options. The source connected last wins for an option that several have.
   *
   * @param source - a signal per option
   */
  abstract connect(source: FlowOptionSource): Unregister;

  /**
   * Allows or forbids interactions while the flow runs, above the inputs. The last writer wins per
   * option: an input that changes afterwards replaces the value written here.
   *
   * @param options - the options to write
   */
  abstract setInteractivity(options: Partial<Readonly<Record<InteractivityOption, boolean>>>): void;

  /** Whether any of the interactivity options is on: what the lock button of the controls shows. */
  abstract readonly interactive: Signal<boolean>;
}
