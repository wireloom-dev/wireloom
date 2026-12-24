import { inject, type Provider } from '@angular/core';
import { FlowAnnouncer } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_KEY_BINDINGS } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { moveSelection, setSelection } from './commands';
import { DefaultFlowAnnouncer } from './default-flow-announcer';
import { FocusedElement } from './focused-element';
import { startA11y } from './start-a11y';

/** The announcer, keyboard navigation and the commands `selection.move` and `selection.set`, for the scope of a flow. */
export function provideA11y(): Provider[] {
  return [
    { provide: FlowAnnouncer, useClass: DefaultFlowAnnouncer },
    FocusedElement,
    ...[moveSelection as FlowCommand, setSelection as FlowCommand].flatMap((command) =>
      provideBuiltIn(FLOW_COMMANDS, () => command),
    ),
    ...provideBuiltIn(FLOW_KEY_BINDINGS, () => inject(FocusedElement).bindings),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startA11y),
  ];
}
