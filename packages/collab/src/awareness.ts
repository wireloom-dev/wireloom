/** What one client says about itself, by field. */
export type AwarenessState = Readonly<Record<string, unknown>>;

/**
 * What the flow needs to show the others: who is there, and what each of them says about itself. The `Awareness` of
 * `y-protocols` fits as it is, and with it the `awareness` of the usual Yjs providers.
 */
export interface CollabAwareness {
  /** The number of this client. */
  readonly clientID: number;
  /** What this client says about itself, `null` when it is not there. */
  getLocalState(): AwarenessState | null;
  /**
   * Says something about this client.
   *
   * @param field - the name of the field. The flow writes the field `wireloom` and no other
   * @param value - plain data
   */
  setLocalStateField(field: string, value: unknown): void;
  /** What everybody says, by the number of the client. */
  getStates(): ReadonlyMap<number, AwarenessState>;
  /** Hears of every change of what somebody says, and of clients that come and go. */
  on(event: 'change', listener: () => void): unknown;
  /** Ends `on()`. */
  off(event: 'change', listener: () => void): unknown;
}

/**
 * The presence of clients that are in one page, for tests and for demonstrations. It has no network. In an
 * application, take the awareness of your Yjs provider.
 *
 * @example
 * ```ts
 * const ada = new LocalAwareness(1);
 * const ben = new LocalAwareness(2);
 * const disconnect = ada.connect(ben);
 * ```
 */
export class LocalAwareness implements CollabAwareness {
  private readonly states = new Map<number, AwarenessState>();
  private readonly listeners = new Set<() => void>();
  private readonly others = new Set<LocalAwareness>();

  /** The number of this client. */
  readonly clientID: number;

  /** @param clientID - a number no other client has, such as the `clientID` of its document */
  constructor(clientID: number) {
    this.clientID = clientID;
    this.states.set(clientID, {});
  }

  /** What this client says about itself. */
  getLocalState(): AwarenessState | null {
    return this.states.get(this.clientID) ?? null;
  }

  /** Says something about this client to everybody it is connected with. */
  setLocalStateField(field: string, value: unknown): void {
    // A copy, as it is after a network.
    const state = { ...this.getLocalState(), [field]: structuredClone(value) };
    this.hear(this.clientID, state);
    for (const other of this.others) other.hear(this.clientID, state);
  }

  /** What everybody says, by the number of the client. */
  getStates(): ReadonlyMap<number, AwarenessState> {
    return this.states;
  }

  /** Hears of every change. */
  on(_: 'change', listener: () => void): void {
    this.listeners.add(listener);
  }

  /** Ends `on()`. */
  off(_: 'change', listener: () => void): void {
    this.listeners.delete(listener);
  }

  /**
   * Lets two clients know of each other.
   *
   * @param other - the other one
   * @returns takes them apart: each is gone for the other
   */
  connect(other: LocalAwareness): () => void {
    const both = [
      [this, other],
      [other, this],
    ] as const;
    for (const [one, two] of both) {
      one.others.add(two);
      two.hear(one.clientID, one.getLocalState());
    }
    return () => {
      for (const [one, two] of both) if (one.others.delete(two)) two.hear(one.clientID, null);
    };
  }

  private hear(clientId: number, state: AwarenessState | null): void {
    if (state) this.states.set(clientId, state);
    else this.states.delete(clientId);
    for (const listener of [...this.listeners]) listener();
  }
}
