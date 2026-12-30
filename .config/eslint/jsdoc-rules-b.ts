import type { RuleRow } from './rule-row.js';

const ARROW_FUNCTION_EXPRESSION = 'ArrowFunctionExpression';

const CLASS_DECLARATION = 'ClassDeclaration';

const CLASS_EXPRESSION = 'ClassExpression';

const FUNCTION_DECLARATION = 'FunctionDeclaration';

const FUNCTION_EXPRESSION = 'FunctionExpression';

const METHOD_DEFINITION = 'MethodDefinition';

const START_LINES = 1;

/**
 * JSDoc rule entries.
 */
export const JSDOC_RULES_B: readonly RuleRow[] = [
  [
    'jsdoc/require-hyphen-before-param-description',
    ['error', 'never'],
  ],
  [
    'jsdoc/require-jsdoc',
    [
      'error',
      {
        enableFixer: false,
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
  [
    'jsdoc/ts-ban-ts-comment',
    'off',
  ],
  [
    'jsdoc/ts-method-signature-style',
    'off',
  ],
  [
    'jsdoc/ts-no-empty-object-type',
    'off',
  ],
  [
    'jsdoc/ts-no-unnecessary-template-expression',
    'off',
  ],
  [
    'jsdoc/ts-prefer-function-type',
    'off',
  ],
  [
    'jsdoc/type-formatting',
    'off',
  ],
];
