import type { RuleRow } from './rule-data.js';

/** Import-statement ESLint rule entries. */
export const IMPORT_RULES: readonly RuleRow[] = [
  [
    'padding-line-between-statements',
    [
      'error',
      {
        blankLine: 'never',
        next: 'import',
        prev: 'import',
      },
    ],
  ],
  [
    'sort-imports',
    ['error', { ignoreCase: true }],
  ],
];
