import type { Provider } from '@angular/core';
import { Keymap } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { DefaultKeymap } from './default-keymap';
import { setInteractive } from './set-interactive';
import { startKeyboard } from './start-keyboard';

/** The keys and the command `flow.setInteractive`, for the scope of a flow. */
export function provideKeyboard(): Provider[] {
  return [
    { provide: Keymap, useClass: DefaultKeymap },
    ...provideBuiltIn(FLOW_COMMANDS, () => setInteractive as FlowCommand),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startKeyboard),
  ];
}
