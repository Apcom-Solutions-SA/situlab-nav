// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'dist/'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-implied-eval': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-restricted-properties': ['error',
        { property: 'innerHTML', message: 'Construire le DOM avec h().' },
        { property: 'outerHTML', message: 'Construire le DOM avec h().' },
      ],
      'no-restricted-globals': ['error',
        { name: 'fetch', message: 'L’extension n’a aucun accès réseau.' },
        { name: 'XMLHttpRequest', message: 'L’extension n’a aucun accès réseau.' },
      ],
    },
  },
  { files: ['extension/**/*.js'], languageOptions: { globals: { ...globals.browser, ...globals.webextensions } } },
  {
    files: ['outils/**', 'tests/**', '*.config.js'],
    languageOptions: { globals: globals.node },
    rules: { 'no-restricted-globals': 'off' },
  },
];
