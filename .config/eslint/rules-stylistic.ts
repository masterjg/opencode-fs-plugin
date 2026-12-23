import type { Linter } from 'eslint';

const INDENT_SIZE = 2;
const LIST_STYLE_SINGLE_LINE_MAX_ITEMS = 2;
const MAX_EMPTY_LINES = 1;
const MAX_LINE_LENGTH = 120;
const MIN_CURLY_ELEMENTS = 1;
const TAB_WIDTH = 2;

/**
 * Stylistic ESLint rule entries.
 *
 * @public
 */
export const STYLISTIC_RULES: readonly (readonly [string, Linter.RuleEntry])[] = [
  ['@stylistic/arrow-parens', ['error', 'as-needed']],
  ['@stylistic/comma-dangle', ['error', 'always-multiline']],
  [
    '@stylistic/curly-newline',
    [
      'error',
      {
        consistent: false,
        minElements: MIN_CURLY_ELEMENTS,
        multiline: true,
      },
    ],
  ],
  ['@stylistic/implicit-arrow-linebreak', 'off'],
  ['@stylistic/indent', [
    'error',
    INDENT_SIZE,
    Object.fromEntries([['VariableDeclarator', 'first']]),
  ]],
  [
    '@stylistic/lines-around-comment',
    [
      'error',
      {
        afterHashbangComment: true,
        allowArrayStart: true,
        allowBlockStart: true,
        allowClassStart: true,
        allowObjectStart: true,
        applyDefaultIgnorePatterns: false,
        beforeLineComment: true,
      },
    ],
  ],
  ['@stylistic/lines-between-class-members', [
    'error',
    'always',
    { exceptAfterOverload: false },
  ]],
  ['@stylistic/list-style', ['error', { singleLine: { maxItems: LIST_STYLE_SINGLE_LINE_MAX_ITEMS } }]],
  [
    '@stylistic/max-len',
    [
      'error',
      {
        code: MAX_LINE_LENGTH,
        ignoreComments: true,
        ignoreStrings: true,
        ignoreTemplateLiterals: true,
        tabWidth: TAB_WIDTH,
      },
    ],
  ],
  ['@stylistic/multiline-ternary', ['error', 'always-multiline']],
  ['@stylistic/no-confusing-arrow', ['error', { allowParens: false }]],
  ['@stylistic/no-extra-parens', [
    'error',
    'all',
    { nestedBinaryExpressions: false },
  ]],
  ['@stylistic/no-mixed-operators', 'error'],
  ['@stylistic/no-mixed-spaces-and-tabs', 'error'],
  ['@stylistic/no-multiple-empty-lines', ['error', { max: MAX_EMPTY_LINES }]],
  ['@stylistic/no-tabs', 'error'],
  ['@stylistic/one-var-declaration-per-line', 'off'],
  ['@stylistic/operator-linebreak', ['error', 'before']],
  ['@stylistic/padded-blocks', ['error', 'never']],
  ['@stylistic/quote-props', ['error', 'as-needed']],
  ['@stylistic/quotes', [
    'error',
    'single',
    { allowTemplateLiterals: 'avoidEscape', avoidEscape: true },
  ]],
  ['@stylistic/space-before-function-paren', ['error', { anonymous: 'never', named: 'never' }]],
  ['@stylistic/template-tag-spacing', ['error', 'always']],
  ['@stylistic/wrap-iife', [
    'error',
    'inside',
    { functionPrototypeMethods: true },
  ]],
  ['@stylistic/yield-star-spacing', ['error', 'before']],
];
