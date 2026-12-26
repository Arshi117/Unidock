import { defineConfig } from 'vitest/config';

/** Looks at the screens in the installed Edge, with made-up units (D-18). */
export default defineConfig({
  test: {
    include: ['tests/screens/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Each test has a window of its own.
    maxConcurrency: 6,
  },
});
