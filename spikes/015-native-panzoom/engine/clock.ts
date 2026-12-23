export interface Clock {
  now(): number;
  /** Returns a function that cancels. */
  frame(callback: () => void): () => void;
  timeout(callback: () => void, ms: number): () => void;
}

export const browserClock: Clock = {
  now: () => performance.now(),
  frame: (callback) => {
    const id = requestAnimationFrame(callback);
    return () => cancelAnimationFrame(id);
  },
  timeout: (callback, ms) => {
    const id = setTimeout(callback, ms);
    return () => clearTimeout(id);
  },
};
