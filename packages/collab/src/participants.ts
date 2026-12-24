import {
  arrayOf,
  modelSchemas,
  validateInput,
  type JsonSchema,
  type Viewport,
  type XYPosition,
} from '@wireloom/kernel';
import type { AwarenessState, CollabAwareness } from './awareness';
import { colorOf } from './colors';
import type { CollabParticipant } from './flow-collab';

/** The field of the awareness that belongs to the flow. */
export const awarenessField = 'wireloom';
/** So many ids of a selection are sent and shown. The whole state goes to everybody with each move of the pointer. */
export const maxSelected = 200;
const maxName = 40;

/** What a client says about itself in the field of the flow. */
export interface Presence {
  readonly name: string;
  readonly color?: string | undefined;
  readonly cursor: XYPosition | null;
  readonly nodes: readonly string[];
  readonly edges: readonly string[];
  readonly viewport: CollabParticipant['viewport'];
}

const ids = arrayOf({ type: 'string' }, { maxItems: maxSelected });
const size: JsonSchema = { type: 'number', minimum: 0 };
const { properties, required = [] } = modelSchemas.Viewport;
const viewport: JsonSchema = {
  ...modelSchemas.Viewport,
  properties: { ...properties, width: size, height: size },
  required: [...required, 'width', 'height'],
};

/** Each part is checked by itself: an older client may know nothing of one of them. */
function read<Value>(schema: JsonSchema, value: unknown, otherwise: Value): Value {
  const checked = validateInput(schema, value, { maxItems: 1000, maxStringLength: 1000, maxIssues: 1 });
  return checked.ok ? (checked.value as Value) : otherwise;
}

/** The first characters of a name, without half of one. */
export const shorten = (name: string): string =>
  Array.from(name.slice(0, 2 * maxName))
    .slice(0, maxName)
    .join('');

function participantOf(clientId: number, state: AwarenessState): CollabParticipant | undefined {
  const said = state[awarenessField];
  if (typeof said !== 'object' || said === null) return undefined;
  const { name, color, cursor, nodes, edges, viewport: visible } = said as Partial<Record<keyof Presence, unknown>>;
  return {
    clientId,
    name: typeof name === 'string' ? shorten(name) : '',
    color: colorOf(color, clientId),
    cursor: read(modelSchemas.XYPosition, cursor, null),
    selection: { nodes: read(ids, nodes, []), edges: read(ids, edges, []) },
    viewport: read<(Viewport & { width: number; height: number }) | null>(viewport, visible, null),
  };
}

/** Reads what the others say. A participant who has said nothing new stays the same object. */
export class Participants {
  private readonly known = new Map<number, { readonly state: unknown; readonly participant: CollabParticipant }>();

  /** @param awareness - where they say it */
  read(awareness: CollabAwareness): CollabParticipant[] {
    const states = awareness.getStates();
    for (const clientId of this.known.keys()) if (!states.has(clientId)) this.known.delete(clientId);
    return [...states]
      .filter(([clientId]) => clientId !== awareness.clientID)
      .sort(([one], [other]) => one - other)
      .flatMap(([clientId, state]) => {
        const said = state[awarenessField];
        const before = this.known.get(clientId);
        if (before?.state === said && before) return [before.participant];
        const participant = participantOf(clientId, state);
        if (participant) this.known.set(clientId, { state: said, participant });
        else this.known.delete(clientId);
        return participant ? [participant] : [];
      });
  }
}
