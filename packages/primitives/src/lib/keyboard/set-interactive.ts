import { inject } from '@angular/core';
import { FlowOptions } from '../contracts';
import type { FlowCommand } from '../types';

/** What the lock button of the controls runs. */
export const setInteractive: FlowCommand<{ interactive: boolean }, undefined> = {
  id: 'flow.setInteractive',
  execute: ({ interactive }) => {
    inject(FlowOptions).setInteractivity({
      nodesDraggable: interactive,
      nodesConnectable: interactive,
      elementsSelectable: interactive,
    });
    return undefined;
  },
  tool: {
    title: 'Lock or unlock the diagram',
    description:
      'Locks or unlocks the diagram for the person who uses it. While it is locked, nodes cannot be dragged, ' +
      'handles cannot be connected and nothing can be selected; the viewport can still be moved. ' +
      'It changes no node and no edge, and returns nothing. Use it only when the user asks for it.',
    inputSchema: {
      type: 'object',
      properties: {
        interactive: {
          type: 'boolean',
          description: '`true` unlocks the diagram, `false` locks it.',
        },
      },
      required: ['interactive'],
      additionalProperties: false,
    },
    readOnly: false,
    // Unlocking also takes back what the application has switched off, so the application is asked.
    consequential: ({ interactive }) => interactive,
    untrustedContent: false,
  },
};
