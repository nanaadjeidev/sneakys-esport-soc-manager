import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    include: ['./tests/**/*.test.js'],
    testTimeout: 30000
  },
  coverage: {
    provider: 'v8',
    all: true,
    include: ['**/*.js'],
    exclude: [
      'node_modules/**',
      'tests/**',
      'data/**',
      'public/**',
      'logs/**',
      'scripts/**',
      'update_*',
      'add_*',
      'check_*',
      'run_migration.js'
    ],
    thresholds: {
      statements: 95,
      branches: 95,
      functions: 95,
      lines: 95
    }
  }
});
