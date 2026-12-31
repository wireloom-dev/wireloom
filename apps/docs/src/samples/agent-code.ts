import { provideWireloom } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentCode } from '@wireloom/primitives/agent-code';
import { withAgentTools } from '@wireloom/primitives/agent-tools';

export const codeProviders = provideWireloom(
  withAgentTools({
    access: 'full',
    // `input` has the code. Show it to somebody who can read it.
    confirm: ({ title, input }) => window.confirm(`${title ?? 'Change'}?\n\n${JSON.stringify(input, null, 2)}`),
  }),
  withAgentSettings(),
  withAgentCode(),
);
