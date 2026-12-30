import type { RuleRow } from './rule-row.js';

const ARROW_FUNCTION_EXPRESSION = 'ArrowFunctionExpression';

const CLASS_DECLARATION = 'ClassDeclaration';

const CLASS_EXPRESSION = 'ClassExpression';

const FUNCTION_DECLARATION = 'FunctionDeclaration';

const FUNCTION_EXPRESSION = 'FunctionExpression';

const METHOD_DEFINITION = 'MethodDefinition';

/**
 * JSDoc rule entries.
 */
export const JSDOC_RULES_B: readonly RuleRow[] = [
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
        require: {
          [ARROW_FUNCTION_EXPRESSION]: true,
          [CLASS_DECLARATION]: true,
          [CLASS_EXPRESSION]: true,
          [FUNCTION_DECLARATION]: true,
          [FUNCTION_EXPRESSION]: true,
          [METHOD_DEFINITION]: true,
        },
        skipInterveningOverloadedDeclarations: false,
      },
    ],
  ],
  [
    'jsdoc/require-next-description',
    'off',
  ],
  [
    'jsdoc/require-next-type',
    'off',
  ],
  [
    'jsdoc/require-param',
    [
      'error',
      {
        checkRestProperty: true,
        useDefaultObjectProperties: true,
      },
    ],
  ],
  [
    'jsdoc/require-param-description',
    [
      'error',
      {
        defaultDestructuredRootDescription: 'The parameter object.',
        setDefaultDestructuredRootDescription: true,
      },
    ],
  ],
  [
    'jsdoc/require-property',
    'off',
  ],
  [
    'jsdoc/require-property-description',
    'off',
  ],
  [
    'jsdoc/require-property-name',
    'off',
  ],
  [
    'jsdoc/require-rejects',
    'off',
  ],
  [
    'jsdoc/require-returns',
    [
      'error',
      {
        enableFixer: true,
      },
    ],
  ],
  [
    'jsdoc/require-returns-check',
    [
      'error',
      {
        exemptAsync: false,
        exemptGenerators: false,
      },
    ],
  ],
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
];
