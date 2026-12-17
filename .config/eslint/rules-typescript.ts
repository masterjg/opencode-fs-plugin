import type { Linter } from "eslint";

import { MEMBER_ORDERING_OPTIONS } from "./member-ordering.js";

const MAX_PARAMS = 5;

/**
 * TypeScript ESLint rule entries.
 *
 * @public
 */
export const TYPESCRIPT_RULES: readonly (readonly [string, Linter.RuleEntry])[] = [
  ["@typescript-eslint/adjacent-overload-signatures", ["error", { ignoreAccessors: true }]],
  [
    "@typescript-eslint/ban-ts-comment",
    [
      "error",
      Object.fromEntries([
        ["ts-check", true],
        ["ts-expect-error", true],
      ]),
    ],
  ],
  ["@typescript-eslint/class-literal-property-style", ["error", "getters"]],
  ["@typescript-eslint/consistent-generic-constructors", ["error", "type-annotation"]],
  [
    "@typescript-eslint/consistent-type-assertions",
    [
      "error",
      {
        arrayLiteralTypeAssertions: "never",
        assertionStyle: "angle-bracket",
        objectLiteralTypeAssertions: "never",
      },
    ],
  ],
  [
    "@typescript-eslint/consistent-type-exports",
    ["error", { fixMixedExportsWithInlineTypeSpecifier: true }],
  ],
  [
    "@typescript-eslint/consistent-type-imports",
    ["error", { fixStyle: "inline-type-imports" }],
  ],
  [
    "@typescript-eslint/explicit-function-return-type",
    ["error", { allowHigherOrderFunctions: false }],
  ],
  [
    "@typescript-eslint/explicit-module-boundary-types",
    ["error", { allowHigherOrderFunctions: false }],
  ],
  ["@typescript-eslint/max-params", ["error", { countVoidThis: true, max: MAX_PARAMS }]],
  ["@typescript-eslint/member-ordering", ["error", MEMBER_ORDERING_OPTIONS]],
  ["@typescript-eslint/no-base-to-string", ["error", { checkUnknown: true }]],
  ["@typescript-eslint/no-confusing-void-expression", ["error", { ignoreArrowShorthand: true }]],
  ["@typescript-eslint/no-dupe-class-members", "off"],
  [
    "@typescript-eslint/no-empty-function",
    [
      "error",
      {
        allow: [
          "decoratedFunctions",
          "overrideMethods",
          "private-constructors",
          "protected-constructors",
        ],
      },
    ],
  ],
  [
    "@typescript-eslint/no-floating-promises",
    ["error", { checkThenables: true, ignoreVoid: false }],
  ],
  ["@typescript-eslint/no-inferrable-types", "off"],
  ["@typescript-eslint/no-invalid-this", "off"],
  [
    "@typescript-eslint/no-magic-numbers",
    [
      "error",
      {
        detectObjects: true,
        ignoreEnums: true,
        ignoreNumericLiteralTypes: true,
        ignoreReadonlyClassProperties: true,
      },
    ],
  ],
  ["@typescript-eslint/no-meaningless-void-operator", ["error", { checkNever: true }]],
  ["@typescript-eslint/no-redeclare", "off"],
  [
    "@typescript-eslint/no-shadow",
    [
      "error",
      {
        builtinGlobals: true,
        hoist: "all",
        ignoreFunctionTypeParameterNameValueShadow: false,
        ignoreTypeValueShadow: false,
      },
    ],
  ],
  ["@typescript-eslint/no-this-alias", ["error", { allowDestructuring: false }]],
  [
    "@typescript-eslint/no-unnecessary-boolean-literal-compare",
    [
      "error",
      {
        allowComparingNullableBooleansToFalse: false,
        allowComparingNullableBooleansToTrue: false,
      },
    ],
  ],
  [
    "@typescript-eslint/no-unnecessary-condition",
    [
      "error",
      {
        allowConstantLoopConditions: "only-allowed-literals",
        checkTypePredicates: true,
      },
    ],
  ],
  ["@typescript-eslint/prefer-nullish-coalescing", ["error", { ignoreConditionalTests: false }]],
  ["@typescript-eslint/prefer-optional-chain", ["error", { requireNullish: true }]],
  ["@typescript-eslint/prefer-regexp-exec", "off"],
  [
    "@typescript-eslint/restrict-plus-operands",
    [
      "error",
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
    "@typescript-eslint/restrict-template-expressions",
    [
      "error",
      {
        allow: [],
        allowAny: false,
        allowBoolean: false,
        allowNullish: false,
        allowRegExp: false,
      },
    ],
  ],
  ["@typescript-eslint/return-await", ["error", "always"]],
  [
    "@typescript-eslint/strict-boolean-expressions",
    [
      "error",
      {
        allowNullableObject: false,
        allowNumber: false,
        allowString: false,
      },
    ],
  ],
  [
    "@typescript-eslint/switch-exhaustiveness-check",
    [
      "error",
      {
        allowDefaultCaseForExhaustiveSwitch: false,
        considerDefaultExhaustiveForUnions: true,
        requireDefaultForNonUnion: true,
      },
    ],
  ],
  [
    "@typescript-eslint/triple-slash-reference",
    ["error", { lib: "never", types: "never" }],
  ],
  [
    "@typescript-eslint/unified-signatures",
    [
      "error",
      {
        ignoreDifferentlyNamedParameters: true,
        ignoreOverloadsWithDifferentJSDoc: true,
      },
    ],
  ],
];
