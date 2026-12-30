import type { RuleRow } from './rule-row.js';

const methodDefinition = 'MethodDefinition';

/**
 * JSDoc rule overrides.
 */
export const JSDOC_RULES: readonly RuleRow[] = [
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
  [
    'jsdoc/no-bad-blocks',
    [
      'error',
      {
        preventAllMultiAsteriskBlocks: true,
      },
    ],
  ],
  [
    'jsdoc/no-blank-blocks',
    [
      'error',
      {
        enableFixer: true,
      },
    ],
  ],
  [
    'jsdoc/no-defaults',
    [
      'error',
      {
        noOptionalParamNames: true,
      },
    ],
  ],
  [
    'jsdoc/normalize-see-links',
    ['error', { wrapBareUrls: true }],
  ],
  [
    'jsdoc/prefer-import-tag',
    'off',
  ],
  [
    'jsdoc/reject-any-type',
    'off',
  ],
  [
    'jsdoc/reject-function-type',
    'off',
  ],
  [
    'jsdoc/require-description',
    [
      'error',
      {
        checkConstructors: false,
        checkGetters: false,
        checkSetters: false,
      },
    ],
  ],
  [
    'jsdoc/require-example',
    'off',
  ],
  [
    'jsdoc/require-file-overview',
    'off',
  ],
  [
    'jsdoc/require-hyphen-before-param-description',
    ['error', 'never'],
  ],
  [
    'jsdoc/require-jsdoc',
    [
      'error',
      {
        checkGetters: true,
        checkSetters: true,
        require: { [methodDefinition]: true },
      },
    ],
  ],
  [
    'jsdoc/require-next-type',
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
    'jsdoc/require-yields-type',
    'off',
  ],
];
