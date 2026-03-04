import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    include: ['./tests/**/*.test.js'],
    testTimeout: 30000,
    fileParallelism: false,
  },
  coverage: {
    provider: 'v8',
    all: false,
    exclude: [
      'node_modules/**',
      'tests/**',
      'scripts/**',
      'services/**',
      'sockets/**',
      'data/**',
      'public/**',
      'logs/**',
      'app.js',
      'index.js',
    ],
    thresholds: {
      statements: 50,
      branches: 40,
      functions: 50,
      lines: 50
    }
  }
});
