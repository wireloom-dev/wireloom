import { STYLE_ROW } from './shaders';

const ROW = STYLE_ROW * 4;

/** Everything about a line or a marker that many of them share, as the texels of a texture. */
export class StyleTable {
  /** Whole rows of the texture, four numbers for each texel. */
  texels = new Float32Array(ROW);
  /** Whether there is something the texture does not have yet. */
  changed = true;
  /** The place of each style. The first texel is for what is not to be seen. */
  private readonly places = new Map<string, number>();
  private next = 1;

  /** How many texels are in use. */
  get size(): number {
    return this.next;
  }

  /**
   * The place of a style, which is where its first texel is.
   *
   * @param key - what tells it from other ones
   * @param describe - the numbers of a new one
   */
  placeOf(key: string, describe: () => readonly number[]): number {
    const known = this.places.get(key);
    if (known !== undefined) return known;
    const numbers = describe();
    const place = this.next;
    this.next += Math.ceil(numbers.length / 4);
    if (this.next * 4 > this.texels.length) {
      const larger = new Float32Array(Math.max(this.texels.length * 2, Math.ceil((this.next * 4) / ROW) * ROW));
      larger.set(this.texels);
      this.texels = larger;
    }
    this.texels.set(numbers, place * 4);
    this.places.set(key, place);
    this.changed = true;
    return place;
  }

  /** Forgets every style. */
  clear(): void {
    this.places.clear();
    this.next = 1;
    this.changed = true;
  }
}
