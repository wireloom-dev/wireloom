import { inject, type Signal } from '@angular/core';
import { defaults } from '@wireloom/kernel';
import { FlowOptions, ViewportState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type ViewportCommand<Id extends string> = FlowCommand<FlowCommandInput<Id>, FlowCommandResult<Id>>;

const zoomLevel = (): number => inject(ViewportState).viewport().zoom;
const limit = (name: 'minZoom' | 'maxZoom'): number => (inject(FlowOptions).get(name) satisfies Signal<number>)();

export const zoomIn: ViewportCommand<'viewport.zoomIn'> = {
  id: 'viewport.zoomIn',
  title: 'Zoom in',
  execute: (options) => inject(ViewportState).zoomBy(defaults.zoomStep, options),
  canExecute: () => zoomLevel() < limit('maxZoom'),
};

export const zoomOut: ViewportCommand<'viewport.zoomOut'> = {
  id: 'viewport.zoomOut',
  title: 'Zoom out',
  execute: (options) => inject(ViewportState).zoomBy(1 / defaults.zoomStep, options),
  canExecute: () => zoomLevel() > limit('minZoom'),
};

export const zoomTo: ViewportCommand<'viewport.zoomTo'> = {
  id: 'viewport.zoomTo',
  title: 'Zoom to a level',
  execute: ({ zoom, ...options }) => inject(ViewportState).zoomTo(zoom, options),
};

export const panBy: ViewportCommand<'viewport.panBy'> = {
  id: 'viewport.panBy',
  title: 'Move the view',
  execute: (delta) => {
    const { x, y } = inject(ViewportState).panBy(delta);
    return x !== 0 || y !== 0;
  },
};

export const setViewport: ViewportCommand<'viewport.set'> = {
  id: 'viewport.set',
  title: 'Set the view',
  execute: ({ duration, ...fields }) => {
    const state = inject(ViewportState);
    return state.setViewport({ ...state.viewport(), ...fields }, duration === undefined ? {} : { duration });
  },
};
