/**
 * Nodes by id in the shape functions of the kernel take. It holds nothing: each entry is read when it
 * is asked for, so a function that needs three nodes costs three nodes, whatever the size of the graph.
 */
export class Lookup<Value> implements ReadonlyMap<string, Value> {
  /**
   * @param ids - the ids, in order
   * @param read - the entry of an id
   */
  constructor(
    private readonly ids: () => readonly string[],
    private readonly read: (id: string) => Value | undefined,
  ) {}

  get size(): number {
    return this.ids().length;
  }
  get(id: string): Value | undefined {
    return this.read(id);
  }
  has(id: string): boolean {
    return this.read(id) !== undefined;
  }
  forEach(callback: (value: Value, id: string, lookup: ReadonlyMap<string, Value>) => void): void {
    for (const [id, value] of this.entries()) callback(value, id, this);
  }
  *entries(): Generator<[string, Value], undefined> {
    for (const id of this.ids()) {
      const value = this.read(id);
      if (value !== undefined) yield [id, value];
    }
  }
  *keys(): Generator<string, undefined> {
    for (const [id] of this.entries()) yield id;
  }
  *values(): Generator<Value, undefined> {
    for (const [, value] of this.entries()) yield value;
  }
  [Symbol.iterator](): Generator<[string, Value], undefined> {
    return this.entries();
  }
}
