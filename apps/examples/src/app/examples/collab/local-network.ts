import type { LocalAwareness } from '@wireloom/collab';
import { applyUpdate, encodeStateAsUpdate, encodeStateVector, type Doc } from 'yjs';

/** Somebody in the network. */
export interface Peer {
  readonly doc: Doc;
  readonly awareness: LocalAwareness;
}

/**
 * Stands for a Yjs provider: it carries updates from one document to the other, in one page. A real one sends them to
 * a server or to other browsers.
 *
 * @returns takes the two apart
 */
export function connect(one: Peer, other: Peer): () => void {
  const network = {};
  const stops = [one.awareness.connect(other.awareness)];
  for (const [from, to] of [
    [one.doc, other.doc],
    [other.doc, one.doc],
  ] as const) {
    // First what the other one has missed, then every update as it comes.
    applyUpdate(to, encodeStateAsUpdate(from, encodeStateVector(to)), network);
    const send = (update: Uint8Array, origin: unknown): void => {
      if (origin !== network) applyUpdate(to, update, network);
    };
    from.on('update', send);
    stops.push(() => {
      from.off('update', send);
    });
  }
  return () => {
    for (const stop of stops) stop();
  };
}
