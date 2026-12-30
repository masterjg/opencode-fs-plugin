import type { RuleRow } from './rule-row.js';

/**
 * Statement-spacing ESLint rule entries.
 */
export const SPACING_RULES: readonly RuleRow[] = [
  [
    'local/no-inner-empty-lines',
    'error',
  ],
  [
    'local/top-level-const-spacing',
    'error',
  ],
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
];
