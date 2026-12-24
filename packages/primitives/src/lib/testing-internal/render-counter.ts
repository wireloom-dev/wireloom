/**
 * Counts how often parts of a template run, to prove that a change refreshed exactly these views.
 *
 * @example
 * ```ts
 * template: `{{ renders.count(id()) }}<app-node />`
 * // ...
 * renders.take(); // forget the first render
 * move('a');
 * await fixture.whenStable();
 * expect(renders.take()).toEqual({ a: 1 });
 * ```
 */
export class RenderCounter {
  private counts: Record<string, number> = {};

  /** Counts one run. Bind it in the template of the part. */
  count(name: string): string {
    this.counts[name] = (this.counts[name] ?? 0) + 1;
    return '';
  }

  /** The runs since the last call, by name. */
  take(): Record<string, number> {
    const counts = this.counts;
    this.counts = {};
    return counts;
  }
}
