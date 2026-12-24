import type { Provider } from '@angular/core';
import { SelectionState } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_GESTURES } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { clearSelectedElements, selectAllElements } from './commands';
import { DefaultSelectionState } from './default-selection-state';
import { Marquee } from './marquee';
import { startClickSelection, startSelectionEvents } from './start-selection';

/** The selection, the gesture `marquee` and the commands `selection.selectAll` and `selection.clear`, for the scope of a flow. */
export function provideSelection(): Provider[] {
  return [
    { provide: SelectionState, useClass: DefaultSelectionState },
    ...provideBuiltIn(FLOW_GESTURES, () => Marquee),
    ...[selectAllElements, clearSelectedElements].flatMap((command) =>
      provideBuiltIn(FLOW_COMMANDS, () => command as FlowCommand),
    ),
    ...[startClickSelection, startSelectionEvents].flatMap((start) => provideBuiltIn(FLOW_BEHAVIORS, () => start)),
  ];
}
