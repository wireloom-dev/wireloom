import type { Provider } from '@angular/core';
import { provideFlowKeys } from '@wireloom/primitives';

/** In a text field the keys belong to the browser, which undoes what was typed. */
const actInsideInputWithModifier = false;

export const historyKeys: Provider[] = provideFlowKeys([
  { keyCode: 'Mod+z', command: 'history.undo', actInsideInputWithModifier },
  // `Mod+y` would take the list of visited pages from the browser on macOS.
  { keyCode: ['Mod+Shift+z', 'Control+y'], command: 'history.redo', actInsideInputWithModifier },
]);
