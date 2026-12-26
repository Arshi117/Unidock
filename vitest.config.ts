import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The screens have checks of their own: vitest.screens.config.ts.
    include: ['src/**/*.test.ts'],
    // Node.js 24 has Temporal, which the browsers have built in, behind this
    // switch only. A switch needs processes of their own.
    pool: 'forks',
    execArgv: ['--harmony-temporal'],
  },
});
