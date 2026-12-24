import { inject, type Signal } from '@angular/core';
import { defaults, type JsonSchema } from '@wireloom/kernel';
import { FlowOptions, ViewportState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type ViewportCommand<Id extends string> = FlowCommand<FlowCommandInput<Id>, FlowCommandResult<Id>>;

const duration: JsonSchema = {
  type: 'number',
  minimum: 0,
  description: 'How long the movement is animated, in milliseconds. Without it the change is immediate.',
};
const change = { readOnly: false, consequential: false, untrustedContent: false } as const;
const result =
  'Returns `true` when it was done, and `false` when the user or another change interrupted the animation.';

const zoomLevel = (): number => inject(ViewportState).viewport().zoom;
const limit = (name: 'minZoom' | 'maxZoom'): number => (inject(FlowOptions).get(name) satisfies Signal<number>)();

export const zoomIn: ViewportCommand<'viewport.zoomIn'> = {
  id: 'viewport.zoomIn',
  execute: (options) => inject(ViewportState).zoomBy(defaults.zoomStep, options),
  canExecute: () => zoomLevel() < limit('maxZoom'),
  tool: {
    title: 'Zoom in',
    description:
      'Zooms into the diagram by one step, a factor of 1.2, around the centre of what is visible. ' +
      `It changes only what the user sees, not the diagram, and stops at the largest zoom level. ${result}`,
    inputSchema: { type: 'object', properties: { duration }, additionalProperties: false },
    ...change,
  },
};

export const zoomOut: ViewportCommand<'viewport.zoomOut'> = {
  id: 'viewport.zoomOut',
  execute: (options) => inject(ViewportState).zoomBy(1 / defaults.zoomStep, options),
  canExecute: () => zoomLevel() > limit('minZoom'),
  tool: {
    title: 'Zoom out',
    description:
      'Zooms out of the diagram by one step, a factor of 1.2, around the centre of what is visible. ' +
      `It changes only what the user sees, not the diagram, and stops at the smallest zoom level. ${result}`,
    inputSchema: { type: 'object', properties: { duration }, additionalProperties: false },
    ...change,
  },
};

export const zoomTo: ViewportCommand<'viewport.zoomTo'> = {
  id: 'viewport.zoomTo',
  execute: ({ zoom, ...options }) => inject(ViewportState).zoomTo(zoom, options),
  tool: {
    title: 'Zoom to a level',
    description:
      'Zooms the diagram to a level around the centre of what is visible. 1 is the natural size, 0.5 half of it. ' +
      `A level outside the limits of the diagram becomes the nearest limit. It changes only what the user sees. ${result}`,
    inputSchema: {
      type: 'object',
      properties: {
        zoom: { type: 'number', exclusiveMinimum: 0, description: 'The zoom level; 1 is the natural size.' },
        duration,
      },
      required: ['zoom'],
      additionalProperties: false,
    },
    ...change,
  },
};

export const panBy: ViewportCommand<'viewport.panBy'> = {
  id: 'viewport.panBy',
  execute: (delta) => {
    const { x, y } = inject(ViewportState).panBy(delta);
    return x !== 0 || y !== 0;
  },
  tool: {
    title: 'Move the view',
    description:
      'Moves the visible part of the diagram by a distance in screen pixels, at once. A positive `x` moves the content ' +
      'to the right and a positive `y` moves it down. It changes only what the user sees, not the position of any node. ' +
      'Returns whether the view moved; `false` means that it is at the edge of the area it may show.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Screen pixels to the right; negative to the left.' },
        y: { type: 'number', description: 'Screen pixels down; negative up.' },
      },
      required: ['x', 'y'],
      additionalProperties: false,
    },
    ...change,
  },
};

export const setViewport: ViewportCommand<'viewport.set'> = {
  id: 'viewport.set',
  execute: ({ duration, ...fields }) => {
    const state = inject(ViewportState);
    return state.setViewport({ ...state.viewport(), ...fields }, duration === undefined ? {} : { duration });
  },
  tool: {
    title: 'Set the view',
    description:
      'Shows an exact part of the diagram. `x` and `y` are where the origin of the diagram is on the screen, in pixels ' +
      'from the top left corner of the canvas, and `zoom` is the scale. A field that is left out keeps its value. ' +
      `The limits for the user do not apply. It changes only what the user sees. ${result}`,
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Screen pixels from the left edge of the canvas to the origin.' },
        y: { type: 'number', description: 'Screen pixels from the top edge of the canvas to the origin.' },
        zoom: { type: 'number', exclusiveMinimum: 0, description: 'The zoom level; 1 is the natural size.' },
        duration,
      },
      additionalProperties: false,
    },
    ...change,
  },
};
