// ESLint "flat config". Roughly the TS equivalent of flake8/ruff or clang-tidy.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.output/', '.wxt/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // WXT auto-imports these (like a prelude), so ESLint would otherwise flag them.
      'no-undef': 'off',
    },
  },
);
