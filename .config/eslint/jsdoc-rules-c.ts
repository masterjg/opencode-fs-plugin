import type { RuleRow } from './rule-row.js';

const START_LINES = 1;

/**
 * JSDoc rule entries.
 */
export const JSDOC_RULES_C: readonly RuleRow[] = [
  [
    'jsdoc/require-template',
    'off',
  ],
  [
    'jsdoc/require-template-description',
    'off',
  ],
  [
    'jsdoc/require-throws',
    'off',
  ],
  [
    'jsdoc/require-throws-description',
    'off',
  ],
  [
    'jsdoc/require-throws-type',
    'off',
  ],
  [
    'jsdoc/require-yields-check',
    [
      'error',
      {
        checkGeneratorsOnly: true,
      },
    ],
  ],
  [
    'jsdoc/require-yields-type',
    'off',
  ],
  [
    'jsdoc/tag-lines',
    [
      'error',
      'never',
      {
        startLines: START_LINES,
      },
    ],
  ],
];
