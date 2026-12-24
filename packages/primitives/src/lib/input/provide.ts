import type { Provider } from '@angular/core';
import { ElementRegistry, InputPipeline, InteractionState } from '../contracts';
import { DefaultInputPipeline } from './default-input-pipeline';
import { DefaultInteractionState } from './default-interaction-state';
import { DefaultElementRegistry } from './element-registry';

/** The input of a flow, for its scope. */
export function provideInput(): Provider[] {
  return [
    { provide: InputPipeline, useClass: DefaultInputPipeline },
    // By class as well: the pipeline tells the state what runs, and hears from the registry what goes.
    DefaultElementRegistry,
    { provide: ElementRegistry, useExisting: DefaultElementRegistry },
    DefaultInteractionState,
    { provide: InteractionState, useExisting: DefaultInteractionState },
  ];
}
