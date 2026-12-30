import type { RuleRow } from './rule-row.js';

const VARIABLE_DECLARATOR_OPTION = 'VariableDeclarator';

/**
 * Minimum elements required to wrap multiline blocks and objects.
 */
const MIN_MULTILINE_ELEMENTS = 1;

/**
 * Indentation width in spaces.
 */
const INDENT_WIDTH = 2;

/**
 * Tab visual width in spaces.
 */
const TAB_WIDTH = 2;

/**
 * Maximum consecutive empty lines.
 */
const MAX_CONSECUTIVE_EMPTY_LINES = 1;

/**
 * Maximum items kept on one line.
 */
const MAX_INLINE_ITEMS = 2;

/**
 * Maximum source line length.
 */
const MAX_LINE_LENGTH = 120;

/**
 * Stylistic ESLint rule entries.
 */
export const STYLISTIC_RULES: readonly RuleRow[] = [
  [
    '@stylistic/arrow-parens',
    ['error', 'as-needed'],
  ],
  [
    '@stylistic/comma-dangle',
    ['error', 'always-multiline'],
  ],
  [
    '@stylistic/curly-newline',
    ['error', {
      consistent: false,
      minElements: MIN_MULTILINE_ELEMENTS,
      multiline: true,
    }],
  ],
  [
    '@stylistic/indent',
    [
      'error',
      INDENT_WIDTH,
      { [VARIABLE_DECLARATOR_OPTION]: 'first' },
    ],
  ],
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
  [
    '@stylistic/lines-between-class-members',
    [
      'error',
      'always',
      { exceptAfterOverload: false },
    ],
  ],
  [
    '@stylistic/list-style',
    ['error', { singleLine: { maxItems: MAX_INLINE_ITEMS } }],
  ],
  [
    '@stylistic/max-len',
    ['error', { code: MAX_LINE_LENGTH, tabWidth: TAB_WIDTH }],
  ],
  [
    '@stylistic/multiline-ternary',
    ['error', 'always-multiline'],
  ],
  [
    '@stylistic/no-confusing-arrow',
    ['error', { allowParens: false }],
  ],
  [
    '@stylistic/no-mixed-operators',
    'error',
  ],
  [
    '@stylistic/no-mixed-spaces-and-tabs',
    'error',
  ],
  [
    '@stylistic/no-multiple-empty-lines',
    ['error', { max: MAX_CONSECUTIVE_EMPTY_LINES }],
  ],
  [
    '@stylistic/no-tabs',
    'error',
  ],
  [
    '@stylistic/one-var-declaration-per-line',
    'off',
  ],
  [
    '@stylistic/operator-linebreak',
    ['error', 'before'],
  ],
  [
    '@stylistic/padded-blocks',
    ['error', 'never'],
  ],
  [
    '@stylistic/quote-props',
    ['error', 'as-needed'],
  ],
  [
    '@stylistic/quotes',
    [
      'error',
      'single',
      { allowTemplateLiterals: 'avoidEscape', avoidEscape: true },
    ],
  ],
  [
    '@stylistic/space-before-function-paren',
    ['error', { anonymous: 'never', named: 'never' }],
  ],
  [
    '@stylistic/template-tag-spacing',
    ['error', 'always'],
  ],
  [
    '@stylistic/wrap-iife',
    [
      'error',
      'inside',
      { functionPrototypeMethods: true },
    ],
  ],
  [
    '@stylistic/yield-star-spacing',
    ['error', 'before'],
  ],
];
