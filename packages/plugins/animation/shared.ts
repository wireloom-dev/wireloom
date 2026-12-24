/** What the callers that belong to one flow share. It ends when the last of them lets go. */
export class Shared<Value extends { destroy(): void }> {
  private readonly values = new WeakMap<object, { readonly value: Value; users: number }>();

  /**
   * @param flow - what stands for the flow
   * @param create - makes the value for the first caller
   * @returns the value, and how this caller lets go of it
   */
  take(flow: object, create: () => Value): { readonly value: Value; readonly release: () => void } {
    const entry = this.values.get(flow) ?? { value: create(), users: 0 };
    this.values.set(flow, entry);
    entry.users += 1;
    return {
      value: entry.value,
      release: () => {
        entry.users -= 1;
        if (entry.users > 0) return;
        this.values.delete(flow);
        entry.value.destroy();
      },
    };
  }
}
