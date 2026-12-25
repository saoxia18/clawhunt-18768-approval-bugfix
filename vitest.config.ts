import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['verifier/**/*.test.ts'],
    pool: 'forks',
    fileParallelism: false,
    testTimeout: 90000,
    hookTimeout: 120000,
    globalSetup: ['./verifier/globalSetup.ts'],
  },
});
