import type { RuleRow } from './rule-row.js';

/**
 * TypeScript ESLint rule entries.
 */
export const TYPESCRIPT_RULES_B: readonly RuleRow[] = [
  [
    '@typescript-eslint/no-base-to-string',
    ['error', { checkUnknown: true }],
  ],
  [
    '@typescript-eslint/no-confusing-void-expression',
    ['error', { ignoreArrowShorthand: true }],
  ],
  [
    '@typescript-eslint/no-dupe-class-members',
    'off',
  ],
  [
    '@typescript-eslint/no-empty-function',
    [
      'error',
      { allow: [
        'decoratedFunctions',
        'overrideMethods',
        'private-constructors',
        'protected-constructors',
      ] },
    ],
  ],
  [
    '@typescript-eslint/no-extraneous-class',
    ['error', { allowStaticOnly: true }],
  ],
  [
    '@typescript-eslint/no-floating-promises',
    ['error', { checkThenables: true, ignoreVoid: false }],
  ],
  [
    '@typescript-eslint/no-inferrable-types',
    'off',
  ],
  [
    '@typescript-eslint/no-invalid-this',
    'off',
  ],
  [
    '@typescript-eslint/no-magic-numbers',
    [
      'error',
      {
        detectObjects: true,
        ignoreEnums: true,
        ignoreNumericLiteralTypes: true,
        ignoreReadonlyClassProperties: true,
      },
    ],
  ],
  [
    '@typescript-eslint/no-meaningless-void-operator',
    ['error', { checkNever: true }],
  ],
  [
    '@typescript-eslint/no-redeclare',
    'off',
  ],
  [
    '@typescript-eslint/no-shadow',
    [
      'error',
      {
        builtinGlobals: true,
        hoist: 'all',
        ignoreFunctionTypeParameterNameValueShadow: false,
        ignoreTypeValueShadow: false,
      },
    ],
  ],
  [
    '@typescript-eslint/no-this-alias',
    ['error', { allowDestructuring: false }],
  ],
  [
    '@typescript-eslint/no-unnecessary-boolean-literal-compare',
    ['error', { allowComparingNullableBooleansToFalse: false, allowComparingNullableBooleansToTrue: false }],
  ],
  [
    '@typescript-eslint/no-unnecessary-condition',
    ['error', { allowConstantLoopConditions: 'only-allowed-literals', checkTypePredicates: true }],
  ],
  [
    '@typescript-eslint/prefer-nullish-coalescing',
    ['error', { ignoreConditionalTests: false }],
  ],
  [
    '@typescript-eslint/prefer-optional-chain',
    ['error', { requireNullish: true }],
  ],
  [
    '@typescript-eslint/prefer-regexp-exec',
    'off',
  ],
  [
    '@typescript-eslint/restrict-plus-operands',
    [
      'error',
      {
        allowAny: false,
        allowBoolean: false,
        allowNullish: false,
        allowNumberAndString: false,
        allowRegExp: false,
      },
    ],
  ],
  [
    '@typescript-eslint/restrict-template-expressions',
    ['error', {
      allow: [],
      allowAny: false,
      allowBoolean: false,
      allowNullish: false,
      allowRegExp: false,
    }],
  ],
  [
    '@typescript-eslint/return-await',
    ['error', 'always'],
  ],
  [
    '@typescript-eslint/strict-boolean-expressions',
    ['error', {
      allowNullableObject: false,
      allowNumber: false,
      allowString: false,
    }],
  ],
  [
    '@typescript-eslint/switch-exhaustiveness-check',
    [
      'error',
      {
        allowDefaultCaseForExhaustiveSwitch: false,
        considerDefaultExhaustiveForUnions: true,
        requireDefaultForNonUnion: true,
      },
    ],
  ],
  [
    '@typescript-eslint/triple-slash-reference',
    ['error', { lib: 'never', types: 'never' }],
  ],
  [
    '@typescript-eslint/unified-signatures',
    ['error', { ignoreDifferentlyNamedParameters: true, ignoreOverloadsWithDifferentJSDoc: true }],
  ],
  [
    '@typescript-eslint/prefer-readonly-parameter-types',
    ['error', { treatMethodsAsReadonly: true }],
  ],
];
