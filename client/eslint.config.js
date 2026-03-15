import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

export default [
  {
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['src/services/**'],
    plugins: { '@typescript-eslint': tsPlugin },
    languageOptions: { parser: tsParser },
    rules: {
      'no-restricted-globals': ['error', {
        name: 'fetch',
        message: 'Import from a service module in src/services/ instead of calling fetch() directly.',
      }],
    },
  },
];
