import type { AgUiContext, AgUiState, AgUiTool } from '@wireloom/plugins/ag-ui';
import { calls, runFinished, runStarted, says, stream, type StreamEvent } from '../scripted-stream';

/** A line of the conversation. */
export interface Message {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'tool';
  readonly content: string;
}

/** What an agent gets for a run. */
export interface RunInput {
  readonly runId: string;
  readonly messages: readonly Message[];
  readonly tools: readonly AgUiTool[];
  readonly context: readonly AgUiContext[];
  readonly state: AgUiState;
}

/** What a model would work out from the messages, the tools and the state. */
function* think({ runId, messages, context, state }: RunInput): Generator<StreamEvent> {
  const last = messages.at(-1);
  yield runStarted(runId);
  if (last?.role === 'tool') {
    const { ok } = JSON.parse(last.content) as { ok: boolean };
    yield* says(runId, ok ? 'Done.' : 'I was not allowed to do that, so nothing has changed.');
  } else if (last?.content.includes('review')) {
    yield* says(runId, 'I put a review before the release.');
    yield* calls(`${runId}-call`, 'graph_patch', {
      add: {
        nodes: [{ id: `review-${runId}`, position: { x: 220, y: 100 }, data: { label: 'Review' } }],
        edges: [
          { source: 'write', target: `review-${runId}` },
          { source: `review-${runId}`, target: 'release' },
        ],
      },
    });
  } else if (last?.content.includes('drafts')) {
    const drafts = Object.keys(state.nodes ?? {}).filter((id) => id.startsWith('draft'));
    yield* says(runId, drafts.length > 0 ? 'I delete the drafts.' : 'There are no drafts.');
    if (drafts.length > 0) yield* calls(`${runId}-call`, 'graph_remove', { nodes: drafts });
  } else {
    yield* says(runId, context.map(({ value }) => value).join(' '));
  }
  yield runFinished(runId);
}

/** Stands for the agent of the application: it gets the input of a run and answers with events. */
export const runAgent = (input: RunInput): AsyncIterable<StreamEvent> => stream(think(input));
