// What all unit tests of Angular code share. `ng test` adds the rest from angular.json.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Pages with hundreds of nodes take seconds when other work keeps the machine busy. A test that hangs still ends.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
