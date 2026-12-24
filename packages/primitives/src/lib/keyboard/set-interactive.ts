import { inject } from '@angular/core';
import { FlowOptions } from '../contracts';
import type { FlowCommand } from '../types';

/** What the lock button of the controls runs. */
export const setInteractive: FlowCommand<{ interactive: boolean }, undefined> = {
  id: 'flow.setInteractive',
  title: 'Lock or unlock the diagram',
  execute: ({ interactive }) => {
    inject(FlowOptions).setInteractivity({
      nodesDraggable: interactive,
      nodesConnectable: interactive,
      elementsSelectable: interactive,
    });
    return undefined;
  },
};
