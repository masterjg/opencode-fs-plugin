import type { RuleRow } from './rule-data.js';

/** Statement-spacing ESLint rule entries. */
export const SPACING_RULES: readonly RuleRow[] = [
  [
    'padding-line-between-statements',
    [
      'error',
      {
        blankLine: 'never',
        next: 'import',
        prev: 'import',
      },
      {
        blankLine: 'always',
        next: 'const',
        prev: 'const',
      },
    ],
  ],
];
