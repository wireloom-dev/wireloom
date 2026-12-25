/** Records further apart than this are two uploads. */
const GAP = 64;

/** Records of one kind, each with as many numbers, as they go to the graphics card. The last number is the style. */
export class Records {
  numbers = new Float32Array(0);
  private styles = new Uint32Array(0);
  /** What was written since the last upload: from and to, in the order of the records. */
  private written: [from: number, to: number][] = [];

  /** @param stride - how many numbers a record has */
  constructor(readonly stride: number) {}

  /** How many there are. */
  get count(): number {
    return this.numbers.length / this.stride;
  }

  /** Makes room for as many records. What was there is gone, and none of the new ones can be seen. */
  resize(count: number): void {
    this.numbers = new Float32Array(count * this.stride);
    this.styles = new Uint32Array(this.numbers.buffer);
    this.written = [];
  }

  /** Writes a record. */
  write(record: number, style: number, numbers: readonly number[]): void {
    const at = record * this.stride;
    this.numbers.set(numbers, at);
    this.styles[at + this.stride - 1] = style;
    const last = this.written.at(-1);
    if (last && record >= last[0] && record <= last[1] + GAP) last[1] = Math.max(last[1], record + 1);
    else this.written.push([record, record + 1]);
  }

  /** What was written since the last call, as few ranges of records. */
  take(): readonly (readonly [from: number, to: number])[] {
    const { written } = this;
    this.written = [];
    return written;
  }
}
