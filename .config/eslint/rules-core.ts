import type { RuleRow } from './rule-data.js';

const IIFE_OPTION = 'IIFEs';
const MAX_COMPLEXITY = 7;

const MAX_DEPTH = 3;

const MAX_LINES = 200;

const MAX_LINES_PER_FUNCTION = 30;

const MAX_NESTED_CALLBACKS = 3;

const MAX_STATEMENTS = 20;

/** Core ESLint rule entries. */
export const CORE_RULES: readonly RuleRow[] = [
  [
    'accessor-pairs',
    ['error', { enforceForTSTypes: true }],
  ],
  [
    'array-callback-return',
    ['error', { checkForEach: true }],
  ],
  [
    'complexity',
    ['error', { max: MAX_COMPLEXITY, variant: 'modified' }],
  ],
  [
    'func-name-matching',
    ['error', { considerPropertyDescriptor: true, includeCommonJSModuleExports: true }],
  ],
  [
    'grouped-accessor-pairs',
    [
      'error',
      'getBeforeSet',
      { enforceForTSTypes: true },
    ],
  ],
  [
    'logical-assignment-operators',
    [
      'error',
      'always',
      { enforceForIfStatements: true },
    ],
  ],
  [
    'max-depth',
    ['error', { max: MAX_DEPTH }],
  ],
  [
    'max-lines',
    ['error', { max: MAX_LINES }],
  ],
  [
    'max-lines-per-function',
    ['error', {
      [IIFE_OPTION]: true,
      max: MAX_LINES_PER_FUNCTION,
      skipBlankLines: true,
      skipComments: true,
    }],
  ],
  [
    'max-nested-callbacks',
    ['error', { checkConstructorCallCallbacks: true, max: MAX_NESTED_CALLBACKS }],
  ],
  [
    'max-statements',
    ['error', MAX_STATEMENTS],
  ],
  [
    'no-constant-binary-expression',
    ['error', { checkRelationalComparisons: true }],
  ],
  [
    'no-continue',
    'off',
  ],
  [
    'no-duplicate-imports',
    ['error', { includeExports: true }],
  ],
  [
    'no-else-return',
    ['error', { allowElseIf: false }],
  ],
  [
    'no-empty',
    ['error', { allowEmptyCatch: true }],
  ],
  [
    'no-extra-boolean-cast',
    ['error', { enforceForInnerExpressions: true }],
  ],
  [
    'no-fallthrough',
    ['error', { reportUnusedFallthroughComment: true }],
  ],
  [
    'no-inner-declarations',
    [
      'error',
      'functions',
      { blockScopedFunctions: 'disallow' },
    ],
  ],
  [
    'no-irregular-whitespace',
    ['error', { skipStrings: false }],
  ],
  [
    'no-return-assign',
    ['error', 'always'],
  ],
  [
    'no-sequences',
    ['error', { allowInParentheses: false }],
  ],
  [
    'no-ternary',
    'off',
  ],
  [
    'no-underscore-dangle',
    [
      'error',
      {
        allowFunctionParams: false,
        allowInArrayDestructuring: false,
        allowInObjectDestructuring: false,
        enforceInClassFields: true,
        enforceInMethodNames: true,
      },
    ],
  ],
  [
    'no-unmodified-loop-condition',
    ['error', { checkConditionalExpressions: true }],
  ],
  [
    'no-unsafe-optional-chaining',
    ['error', { disallowArithmeticOperators: true }],
  ],
  [
    'one-var',
    ['error', 'never'],
  ],
  [
    'prefer-arrow-callback',
    ['error', { allowUnboundThis: false }],
  ],
  [
    'prefer-const',
    ['error', { destructuring: 'all' }],
  ],
  [
    'prefer-regex-literals',
    ['error', { disallowRedundantWrapping: true }],
  ],
  [
    'preserve-caught-error',
    ['error', { requireCatchParameter: true }],
  ],
  [
    'sort-imports',
    ['error', { ignoreCase: true }],
  ],
  [
    'sort-keys',
    [
      'error',
      'asc',
      { caseSensitive: false, natural: true },
    ],
  ],
  [
    'sort-vars',
    ['error', { ignoreCase: true }],
  ],
  [
    'strict',
    ['error', 'global'],
  ],
  [
    'use-isnan',
    ['error', { enforceForIndexOf: true }],
  ],
  [
    'valid-typeof',
    ['error', { requireStringLiterals: true }],
  ],
  [
    'vars-on-top',
    'off',
  ],
];
