import { fieldOf, textOf, type AgUiEvent } from './ag-ui-event';

/** A call whose arguments are complete. */
export interface CompleteCall {
  readonly id: string;
  readonly name: string;
  /** The arguments, as the agent wrote them. */
  readonly text: string;
  /** Whether the stream has mixed up two calls with one id, so that nobody knows what was meant. */
  readonly isBroken: boolean;
}

interface OpenCall {
  readonly name: string;
  readonly parts: string[];
  length: number;
  isBroken: boolean;
  /** Set for a call made of chunks, which has no end of its own: the sub-agent it is from, or `''`. */
  readonly lane?: string;
}

/** One more than `FlowTools` reads, so that it is the one who says that a text is too long. */
const maxText = 200_001;
/** How many calls may be under way, and how many ids are remembered. */
const maxOpen = 100;
const maxClosed = 10_000;

/** What may come between two chunks of one call. */
const besides = /^(RAW|ACTIVITY_.*|REASONING_ENCRYPTED_VALUE|SUBAGENT_STARTED)$/;

/**
 * Puts tool calls together from the events of a stream. A call is complete at its end event and never before; what
 * comes in the wrong order is not a call.
 */
export class ToolCalls {
  private readonly open = new Map<string, OpenCall>();
  /** Calls that are complete. The same id again would run the same thing twice. */
  private readonly closed = new Set<string>();
  private run: string | undefined;

  /**
   * Takes the next event.
   *
   * @param event - an event of any type
   * @returns the calls that are complete with it
   */
  next(event: AgUiEvent): readonly CompleteCall[] {
    const { type } = event;
    if (type === 'RUN_ERROR') this.drop();
    if (type === 'RUN_STARTED') this.start(event);
    if (type === 'SUBAGENT_ERROR') this.drop(textOf(event, 'subagentRunId'));
    const complete = this.endChunks(event);
    const id = textOf(event, 'toolCallId');
    if (type === 'RUN_FINISHED') this.drop();
    if (type === 'TOOL_CALL_CHUNK') this.addChunk(event, id);
    else if (id !== undefined) {
      if (type === 'TOOL_CALL_START') this.begin(id, textOf(event, 'toolCallName'));
      else if (type === 'TOOL_CALL_ARGS') this.append(id, fieldOf(event, 'delta'));
      else if (type === 'TOOL_CALL_END') return [...complete, ...this.end(id)];
    }
    return complete;
  }

  /**
   * Forgets the calls that are not complete.
   *
   * @param lane - only the ones made of chunks of this sub-agent
   */
  drop(lane?: string): void {
    for (const [id, call] of this.open) if (lane === undefined || call.lane === lane) this.open.delete(id);
  }

  private start(event: AgUiEvent): void {
    const run = textOf(event, 'runId');
    if (run !== undefined && run === this.run) return;
    this.run = run;
    this.drop();
    this.closed.clear();
  }

  private begin(id: string, name: string | undefined, lane?: string): void {
    const known = this.open.get(id);
    if (known) known.isBroken = true;
    else if (name !== undefined && !this.closed.has(id) && this.open.size < maxOpen) {
      this.open.set(id, { name, parts: [], length: 0, isBroken: false, ...(lane !== undefined && { lane }) });
    }
  }

  private append(id: string, delta: unknown): void {
    const call = this.open.get(id);
    if (!call || typeof delta !== 'string' || call.length >= maxText) return;
    const part = delta.slice(0, maxText - call.length);
    call.parts.push(part);
    call.length += part.length;
  }

  private end(id: string): readonly CompleteCall[] {
    const call = this.open.get(id);
    if (!call) return [];
    this.open.delete(id);
    if (this.closed.size < maxClosed) this.closed.add(id);
    return [{ id, name: call.name, text: call.parts.join(''), isBroken: call.isBroken }];
  }

  private addChunk(event: AgUiEvent, id: string | undefined): void {
    const lane = laneOf(event);
    const current = id ?? [...this.open].find(([, call]) => call.lane === lane)?.[0];
    if (current === undefined) return;
    if (!this.open.has(current)) this.begin(current, textOf(event, 'toolCallName'), lane);
    this.append(current, fieldOf(event, 'delta'));
  }

  /** A call made of chunks is complete when something else goes on in its lane. */
  private endChunks(event: AgUiEvent): readonly CompleteCall[] {
    const { type } = event;
    if (besides.test(type)) return [];
    const lane = laneOf(event);
    const id = textOf(event, 'toolCallId');
    const continues = type === 'TOOL_CALL_CHUNK' || type === 'TOOL_CALL_ARGS' || type === 'TOOL_CALL_END';
    return [...this.open].flatMap(([open, call]) => {
      if (call.lane === undefined || (call.lane !== lane && !type.startsWith('RUN_'))) return [];
      return continues && (id === undefined || id === open) ? [] : this.end(open);
    });
  }
}

const laneOf = (event: AgUiEvent): string => textOf(event, 'subagentRunId') ?? '';
