import type { Provider } from '@angular/core';
import { Keymap } from '../contracts';
import { DefaultKeymap } from './default-keymap';

/** The keys and the command `flow.setInteractive`, for the scope of a flow. */
export function provideKeyboard(): Provider[] {
  return [{ provide: Keymap, useClass: DefaultKeymap }];
}
