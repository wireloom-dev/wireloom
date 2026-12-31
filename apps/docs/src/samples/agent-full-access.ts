import { provideWireloom } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';

export const agentProviders = [
  provideWireloom(
    withAgentTools({
      access: 'full',
      functions: {
        isValidConnection: {
          noLoops: { description: 'A node cannot be connected to itself.', run: ({ source, target }) => source !== target },
        },
      },
      confirm: ({ title }) => window.confirm(`Allow the agent: ${title ?? 'a change'}?`),
    }),
    withAgentSettings(),
  ),
  provideWebglEdgeLayer({ renderer: 'svg' }),
];
