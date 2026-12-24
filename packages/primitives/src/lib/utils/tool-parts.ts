import type { JsonSchema } from '@wireloom/kernel';

/** What an agent is told about a command that anybody may run: it changes something, and nothing serious. */
export const harmlessChange = { readOnly: false, consequential: false, untrustedContent: false } as const;

/** The input of a movement of the viewport that says how long it takes. */
export const durationSchema: JsonSchema = {
  type: 'number',
  minimum: 0,
  description: 'How long the movement is animated, in milliseconds. Without it the change is immediate.',
};
