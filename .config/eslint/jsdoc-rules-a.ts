import type { RuleRow } from './rule-row.js';

/**
 * JSDoc rule entries.
 */
export const JSDOC_RULES_A: readonly RuleRow[] = [
  [
    'jsdoc/check-access',
    'off',
  ],
  [
    'jsdoc/check-param-names',
    [
      'error',
      {
        checkRestProperty: true,
        disableExtraPropertyReporting: true,
        enableFixer: true,
        extraParams: true,
        useDefaultObjectProperties: true,
      },
    ],
  ],
  [
    'jsdoc/check-property-names',
    'off',
  ],
  [
    'jsdoc/check-syntax',
    'off',
  ],
  [
    'jsdoc/check-tag-names',
    [
      'error',
      {
        inlineTags: [
          'link',
          'linkcode',
          'linkplain',
        ],
        typed: true,
      },
    ],
  ],
  [
    'jsdoc/check-template-names',
    'off',
  ],
  [
    'jsdoc/check-types',
    'off',
  ],
  [
    'jsdoc/check-values',
    'off',
  ],
  [
    'jsdoc/convert-to-jsdoc-comments',
    'off',
  ],
  [
    'jsdoc/empty-tags',
    'off',
  ],
  [
    'jsdoc/escape-inline-tags',
    [
      'error',
      {
        enableFixer: true,
        fixType: 'backticks',
      },
    ],
  ],
  [
    'jsdoc/implements-on-classes',
    'off',
  ],
  [
    'jsdoc/imports-as-dependencies',
    'off',
  ],
  [
    'jsdoc/match-description',
    'off',
  ],
  [
    'jsdoc/multiline-blocks',
    [
      'error',
      {
        noSingleLineBlocks: true,
        singleLineTags: [],
      },
    ],
  ],
];
