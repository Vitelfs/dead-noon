import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dist-*/**',
      '**/.turbo/**',
      '.shots/**',
      'test-results/**',
      '**/generated/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  {
    files: ['apps/web/src/**', 'apps/web/tools/preview.ts', 'packages/ui/src/**'],
    ...reactHooks.configs.flat.recommended,
    languageOptions: { globals: globals.browser },
  },
  {
    // The rules of the game must stay independent of rendering, browser, network and framework.
    files: ['packages/game-core/src/**', 'packages/shared-types/src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['three', 'three/*', 'react', 'react-dom', '@colyseus/*', 'node:*'] },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'performance',
        'setTimeout',
        'setInterval',
        'process',
      ],
    },
  },
);
