import type { RuleRow } from './rule-data.js';

/** Import-statement ESLint rule entries. */
export const IMPORT_RULES: readonly RuleRow[] = [
  [
    'sort-imports',
    ['error', { ignoreCase: true }],
  ],
];
