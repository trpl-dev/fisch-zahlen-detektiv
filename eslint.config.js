import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['js/**'], languageOptions: { globals: globals.browser } },
  { files: ['sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['scripts/**', 'tests/**', 'e2e/**', '*.config.js'], languageOptions: { globals: globals.node } },
  { files: ['e2e/**'], languageOptions: { globals: globals.browser } },
];
