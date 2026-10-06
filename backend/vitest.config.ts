import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/safe-environment.ts'],
    globals: false,
    hookTimeout: 120_000,
    testTimeout: 30_000,
    maxWorkers: 2,
    minWorkers: 1,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
