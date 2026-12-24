import type { Provider } from '@angular/core';
import { SelectionState } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_GESTURES } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIns } from '../utils/extensions';
import { clearSelectedElements, selectAllElements } from './commands';
import { DefaultSelectionState } from './default-selection-state';
import { Marquee } from './marquee';
import { startClickSelection, startSelectionEvents } from './start-selection';

/** The selection, the gesture `marquee` and the commands `selection.selectAll` and `selection.clear`, for the scope of a flow. */
export function provideSelection(): Provider[] {
  return [
    { provide: SelectionState, useClass: DefaultSelectionState },
    ...provideBuiltIns(FLOW_GESTURES, Marquee),
    ...provideBuiltIns(FLOW_COMMANDS, selectAllElements as FlowCommand, clearSelectedElements as FlowCommand),
    ...provideBuiltIns(FLOW_BEHAVIORS, startClickSelection, startSelectionEvents),
  ];
}
