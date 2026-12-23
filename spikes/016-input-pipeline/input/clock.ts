/** Frames and timers. Time-driven work goes through this, so tests own the time. */
export interface FlowClock {
  now(): number;
  delay(ms: number, run: () => void): () => void;
  frame(run: () => void): () => void;
}

export class BrowserClock implements FlowClock {
  now(): number {
    return performance.now();
  }
  delay(ms: number, run: () => void): () => void {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  }
  frame(run: () => void): () => void {
    const id = requestAnimationFrame(run);
    return () => cancelAnimationFrame(id);
  }
}

/** Time only moves when `advance` is called; a frame is 16 ms. */
export class ManualClock implements FlowClock {
  private time = 0;
  private tasks: { at: number; run: () => void }[] = [];
  now(): number {
    return this.time;
  }
  delay(ms: number, run: () => void): () => void {
    const task = { at: this.time + ms, run };
    this.tasks.push(task);
    return () => (this.tasks = this.tasks.filter((t) => t !== task));
  }
  frame(run: () => void): () => void {
    return this.delay(16, run);
  }
  advance(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      const next = this.tasks.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.tasks = this.tasks.filter((t) => t !== next);
      this.time = next.at;
      next.run();
    }
    this.time = end;
  }
  get pending(): number {
    return this.tasks.length;
  }
}
