import type { Provider } from '@angular/core';
import { SelectionState } from '../contracts';
import { DefaultSelectionState } from './default-selection-state';

/** The selection, the gesture `marquee` and the commands `selection.selectAll` and `selection.clear`, for the scope of a flow. */
export function provideSelection(): Provider[] {
  return [{ provide: SelectionState, useClass: DefaultSelectionState }];
}
