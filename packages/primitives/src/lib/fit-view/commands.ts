import { inject } from '@angular/core';
import { FitViewController, NodesState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type FitViewCommand = FlowCommand<FlowCommandInput<'viewport.fitView'>, FlowCommandResult<'viewport.fitView'>>;

export const fitView: FitViewCommand = {
  id: 'viewport.fitView',
  title: 'Fit the diagram into view',
  execute: ({ nodeIds, ...options } = {}) =>
    inject(FitViewController).fitView(nodeIds ? { ...options, nodes: nodeIds.map((id) => ({ id })) } : options),
  canExecute: () => inject(NodesState).ids().length > 0,
};
