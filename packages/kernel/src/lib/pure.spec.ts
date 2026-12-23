import { describe, expect, it } from 'vitest';

describe('kernel test project', () => {
  it('runs in plain Node, without a DOM', () => {
    expect('window' in globalThis).toBe(false);
    expect('document' in globalThis).toBe(false);
  });
});
