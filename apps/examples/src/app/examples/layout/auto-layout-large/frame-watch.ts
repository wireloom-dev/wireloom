/** The longest time between two frames, in milliseconds. With nothing to do it is the time of one frame. */
export class FrameWatch {
  private frame: number | undefined;
  private last = 0;
  private longest = 0;

  start(): void {
    this.stop();
    this.last = performance.now();
    this.longest = 0;
    const next = (): void => {
      this.note();
      this.frame = requestAnimationFrame(next);
    };
    this.frame = requestAnimationFrame(next);
  }

  stop(): number {
    if (this.frame === undefined) return this.longest;
    cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.note();
    return this.longest;
  }

  private note(): void {
    const now = performance.now();
    this.longest = Math.max(this.longest, now - this.last);
    this.last = now;
  }
}
