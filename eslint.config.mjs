import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/node_modules/**',
    'dist/**',
    'release/**',
    'test-results/**',
    'playwright-report/**',
    '.cache/**',
    '.idea/**',
  ]),
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    extends: [js.configs.recommended],
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      'simple-import-sort/imports': 'error',
      'no-duplicate-imports': 'error',
    },
  },
  {
    files: ['**/*.{ts,mts,cts}'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    files: ['src/**/*.{js,mjs,ts,mts}'],
    languageOptions: { globals: { ...globals.browser, chrome: 'readonly' } },
  },
  {
    files: [
      'scripts/**/*.{js,mjs,cjs}',
      'tests/**/*.{js,mjs,cjs,ts,mts,cts}',
      '*.{js,mjs,cjs,ts,mts,cts}',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    // Playwright evaluates these callbacks inside the extension's browser pages.
    files: ['scripts/screenshots.mjs'],
    languageOptions: {
      globals: { chrome: 'readonly', document: 'readonly', window: 'readonly' },
    },
  },
  prettier,
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    rules: { curly: ['error', 'all'] },
  },
);
