import type { Result, firstDraw } from './scenarios';

/** What `measure.mjs` calls. */
export interface Measure {
  first(): ReturnType<typeof firstDraw>;
  warmUp(name: string): Promise<void>;
  run(steps: number, limit: number): Promise<Result>;
  end(): void;
}

declare global {
  interface Window {
    measure: Measure;
  }
}
