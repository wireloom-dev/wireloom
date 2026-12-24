import type { Provider } from '@angular/core';
import { provideFlowKeys, type KeySample } from '@wireloom/primitives';

/** In a text field the keys belong to the browser. */
const actInsideInputWithModifier = false;

/** Whether no text of the page is selected. The browser copies that. */
const noText = ({ event }: KeySample): boolean => !event.view?.getSelection()?.toString();

export const clipboardKeys: Provider[] = provideFlowKeys([
  { keyCode: 'Mod+c', command: 'clipboard.copy', actInsideInputWithModifier, when: noText },
  { keyCode: 'Mod+x', command: 'clipboard.cut', actInsideInputWithModifier, when: noText },
  { keyCode: 'Mod+v', command: 'clipboard.paste', actInsideInputWithModifier },
  { keyCode: 'Mod+d', command: 'clipboard.duplicate', actInsideInputWithModifier },
]);
