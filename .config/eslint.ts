import js from "@eslint/js";
// import jsdoc from "eslint-plugin-jsdoc";
// import n from "eslint-plugin-n";
// import unicorn from "eslint-plugin-unicorn";
// import tsdoc from "eslint-plugin-tsdoc";
import tseslint from "typescript-eslint";
import { defineConfig, includeIgnoreFile } from "eslint/config";
// import type { Linter } from "eslint";
// import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// interface ProjectOptions {
//   [key: string]: unknown;
//   parserOptions: {
//     project: string[];
//     tsconfigRootDir: string;
//   };
// }

// interface SyncSelector {
//   selector: string;
//   message: string;
// }

// type PaddingRule = readonly [blankLine: "always" | "any" | "never", prev: string, next: string];

// const UNICORN_RULES: readonly string[] = ["prefer-array-flat-map", "prefer-at", "prefer-date-now", "prefer-default-parameters", "prefer-includes", "prefer-logical-operator-over-ternary", "prefer-math-trunc", "prefer-negative-index", "prefer-node-protocol", "prefer-number-properties", "prefer-object-from-entries", "prefer-optional-catch-binding", "prefer-spread", "prefer-string-repeat", "prefer-string-replace-all", "prefer-type-error"];
// const configDir: string = dirname(dirname(fileURLToPath(import.meta.url)));
// const TS_FILES: string[] = ["src/**/*.ts", "test/**/*.ts", ".config/*.ts"];
// const PROJECT: ProjectOptions = { parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: configDir } };
// const PADDING: readonly PaddingRule[] = [["always", "import", "*"], ["any", "import", "import"], ["always", "*", "function"], ["always", "function", "*"], ["always", "*", "class"], ["always", "class", "*"]];
// const JSDOC_REQUIRED_NODES: readonly string[] = ["ArrowFunctionExpression", "ClassDeclaration", "ClassExpression", "FunctionDeclaration", "FunctionExpression", "MethodDefinition"];
// const SYNC_MESSAGE: string = "Use the async filesystem or process API.";
// const SYNC_SELECTORS: readonly SyncSelector[] = ["property.name", "name"].map((callee: string): SyncSelector => ({ selector: `CallExpression[callee.${callee}=/Sync$/]`, message: SYNC_MESSAGE }));
// const TEST_RULES: Linter.RulesRecord = { "no-restricted-syntax": ["error", ...SYNC_SELECTORS] };

/**
 * ESLint configuration for the plugin.
 *
 * @public
 */
export default defineConfig([
  includeIgnoreFile(
    fileURLToPath(new URL("../.gitignore", import.meta.url)),
    { gitignoreResolution: true }
  ),
  {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "error"
    }
  },
  {
    files: [
      ".config/**/*.ts",
      "src/**/*.ts",
      "test/**/*.ts",
    ],
    extends: [
      js.configs.all,
      tseslint.configs.all,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: fileURLToPath(new URL("..", import.meta.url)),
      },
    },
    rules: {
      "array-callback-return": ["error", { checkForEach: true }],
      "no-constant-binary-expression": ["error", { checkRelationalComparisons: true }],
      "no-duplicate-imports": ["error", { includeExports: true }],
      "no-fallthrough": ["error", { reportUnusedFallthroughComment: true }],
      "no-inner-declarations": ["error", "functions", { blockScopedFunctions: "disallow" }],
      "no-irregular-whitespace": ["error", { skipStrings: false }],
      "no-unmodified-loop-condition": ["error", { checkConditionalExpressions: true }],
      "no-unsafe-optional-chaining": ["error", { disallowArithmeticOperators: true }],
      "use-isnan": ["error", { enforceForIndexOf: true }],
      "valid-typeof": ["error", { requireStringLiterals: true }],
      "accessor-pairs": ["error", { enforceForTSTypes: true }],
      "complexity": ["error", { max: 7, variant: "modified" }],
      "func-name-matching": ["error", {
        considerPropertyDescriptor: true,
        includeCommonJSModuleExports: true,
      }],
      "grouped-accessor-pairs": ["error", "getBeforeSet", { enforceForTSTypes: true }],
      "logical-assignment-operators": ["error", "always", { enforceForIfStatements: true }],
      "max-depth": ["error", { max: 3 }],
      "max-lines": ["error", { max: 200 }],
      "max-lines-per-function": ["error", {
        max: 30,
        skipBlankLines: true,
        skipComments: true,
        IIFEs: true,
      }],
      "max-nested-callbacks": ["error", {
        max: 3,
        checkConstructorCallCallbacks: true,
      }],
      "max-statements": ["error", 20],
      "no-continue": "off",
      "no-else-return": ["error", { allowElseIf: false }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-extra-boolean-cast": ["error", { enforceForInnerExpressions: true }],
      "no-return-assign": ["error", "always"],
      "no-sequences": ["error", { allowInParentheses: false }],
      "no-ternary": "off",
      "no-underscore-dangle": ["error", {
        allowFunctionParams: false,
        allowInArrayDestructuring: false,
        allowInObjectDestructuring: false,
        enforceInClassFields: true,
        enforceInMethodNames: true,
      }],
      "one-var": ["error", "never"],
      "prefer-arrow-callback": ["error", { allowUnboundThis: false }],
      "prefer-const": ["error", { destructuring: "all" }],
      "prefer-regex-literals": ["error", { disallowRedundantWrapping: true }],
      "preserve-caught-error": ["error", { requireCatchParameter: true }],
      "sort-imports": ["error", { ignoreCase: true }],
      "sort-keys": ["error", "asc", { caseSensitive: false, natural: true }],
      "sort-vars": ["error", { ignoreCase: true }],
      "strict": ["error", "global"],
      "vars-on-top": "off",
      "@typescript-eslint/adjacent-overload-signatures": ["error", { ignoreAccessors: true }],
      "@typescript-eslint/ban-ts-comment": ["error", {
        "ts-check": true,
        "ts-expect-error": true,
      }],
      "@typescript-eslint/class-literal-property-style": ["error", "getters"],
      "@typescript-eslint/consistent-generic-constructors": ["error", "type-annotation"],
      "@typescript-eslint/consistent-type-assertions": ["error", {
        arrayLiteralTypeAssertions: "never",
        assertionStyle: "angle-bracket",
        objectLiteralTypeAssertions: "never",
      }],
      "@typescript-eslint/consistent-type-exports": ["error", { fixMixedExportsWithInlineTypeSpecifier: true }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/explicit-function-return-type": ["error", { allowHigherOrderFunctions: false }],
      "@typescript-eslint/explicit-module-boundary-types": ["error", { allowHigherOrderFunctions: false }],
      "@typescript-eslint/max-params": ["error", { max: 5, countVoidThis: true }],
      "@typescript-eslint/member-ordering": ["error", {
        default: {
          memberTypes: [
            "signature",
            "call-signature",
            "public-static-field",
            "protected-static-field",
            "private-static-field",
            "#private-static-field",
            "public-decorated-field",
            "protected-decorated-field",
            "private-decorated-field",
            "public-instance-field",
            "protected-instance-field",
            "private-instance-field",
            "#private-instance-field",
            "public-abstract-field",
            "protected-abstract-field",
            "public-field",
            "protected-field",
            "private-field",
            "#private-field",
            "static-field",
            "instance-field",
            "abstract-field",
            "decorated-field",
            "field",
            "static-initialization",
            "public-constructor",
            "protected-constructor",
            "private-constructor",
            "constructor",
            "public-static-accessor",
            "protected-static-accessor",
            "private-static-accessor",
            "#private-static-accessor",
            "public-decorated-accessor",
            "protected-decorated-accessor",
            "private-decorated-accessor",
            "public-instance-accessor",
            "protected-instance-accessor",
            "private-instance-accessor",
            "#private-instance-accessor",
            "public-abstract-accessor",
            "protected-abstract-accessor",
            "public-accessor",
            "protected-accessor",
            "private-accessor",
            "#private-accessor",
            "static-accessor",
            "instance-accessor",
            "abstract-accessor",
            "decorated-accessor",
            "accessor",
            ["public-static-get", "public-static-set"],
            ["protected-static-get", "protected-static-set"],
            ["private-static-get", "private-static-set"],
            ["#private-static-get", "#private-static-set"],
            ["public-decorated-get", "public-decorated-set"],
            ["protected-decorated-get", "protected-decorated-set"],
            ["private-decorated-get", "private-decorated-set"],
            ["public-instance-get", "public-instance-set"],
            ["protected-instance-get", "protected-instance-set"],
            ["private-instance-get", "private-instance-set"],
            ["#private-instance-get", "#private-instance-set"],
            ["public-abstract-get", "public-abstract-set"],
            ["protected-abstract-get", "protected-abstract-set"],
            ["public-get", "public-set"],
            ["protected-get", "protected-set"],
            ["private-get", "private-set"],
            ["#private-get", "#private-set"],
            ["static-get", "static-set"],
            ["instance-get", "instance-set"],
            ["abstract-get", "abstract-set"],
            ["decorated-get", "decorated-set"],
            ["get", "set"],
            "public-static-method",
            "protected-static-method",
            "private-static-method",
            "#private-static-method",
            "public-decorated-method",
            "protected-decorated-method",
            "private-decorated-method",
            "public-instance-method",
            "protected-instance-method",
            "private-instance-method",
            "#private-instance-method",
            "public-abstract-method",
            "protected-abstract-method",
            "public-method",
            "protected-method",
            "private-method",
            "#private-method",
            "static-method",
            "instance-method",
            "abstract-method",
            "decorated-method",
            "method",
          ],
          order: "natural-case-insensitive",
        },
      }],
      "@typescript-eslint/no-base-to-string": ["error", { checkUnknown: true }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      "@typescript-eslint/no-dupe-class-members": "off",
      "@typescript-eslint/no-empty-function": ["error", {
        allow: [
          "decoratedFunctions",
          "overrideMethods",
          "private-constructors",
          "protected-constructors",
        ],
      }],
      "@typescript-eslint/no-floating-promises": ["error", { checkThenables: true, ignoreVoid: false }],
      "@typescript-eslint/no-inferrable-types": "off",
      "@typescript-eslint/no-invalid-this": "off",
      "@typescript-eslint/no-magic-numbers": ["error", {
        detectObjects: true,
        ignoreEnums: true,
        ignoreNumericLiteralTypes: true,
        ignoreReadonlyClassProperties: true,
      }],
      "@typescript-eslint/no-meaningless-void-operator": ["error", { checkNever: true }],
      "@typescript-eslint/no-redeclare": "off",
      "@typescript-eslint/no-shadow": ["error", {
        builtinGlobals: true,
        hoist: "all",
        ignoreTypeValueShadow: false,
        ignoreFunctionTypeParameterNameValueShadow: false,
      }],
      "@typescript-eslint/no-this-alias": ["error", { allowDestructuring: false }],
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": ["error", {
        allowComparingNullableBooleansToFalse: false,
        allowComparingNullableBooleansToTrue: false,
      }],
      "@typescript-eslint/no-unnecessary-condition": ["error", {
        allowConstantLoopConditions: "only-allowed-literals",
        checkTypePredicates: true,
      }],
      "@typescript-eslint/prefer-nullish-coalescing": ["error", { ignoreConditionalTests: false }],
      "@typescript-eslint/prefer-optional-chain": ["error", { requireNullish: true }],
      "@typescript-eslint/prefer-regexp-exec": "off",
      "@typescript-eslint/restrict-plus-operands": ["error", {
        allowAny: false,
        allowBoolean: false,
        allowNullish: false,
        allowNumberAndString: false,
        allowRegExp: false,
      }],
      "@typescript-eslint/restrict-template-expressions": ["error", {
        allow: [],
        allowAny: false,
        allowBoolean: false,
        allowNullish: false,
        allowRegExp: false,
      }],
      "@typescript-eslint/return-await": ["error", "always"],
      "@typescript-eslint/strict-boolean-expressions": ["error", {
        allowNullableObject: false,
        allowNumber: false,
        allowString: false,
      }],
      "@typescript-eslint/switch-exhaustiveness-check": ["error", {
        allowDefaultCaseForExhaustiveSwitch: false,
        considerDefaultExhaustiveForUnions: true,
        requireDefaultForNonUnion: true,
      }],
      "@typescript-eslint/triple-slash-reference": ["error", {
        lib: "never",
        types: "never",
      }],
      "@typescript-eslint/unified-signatures": ["error", {
        ignoreDifferentlyNamedParameters: true,
        ignoreOverloadsWithDifferentJSDoc: true,
      }],
    }
  }
  // { ignores: ["tmp/**", "node_modules/**", ".npm-cache/**"] },
  // js.configs.recommended,
  // ...tseslint.configs.strictTypeChecked,
  // ...tseslint.configs.stylisticTypeChecked,
  // n.configs["flat/recommended-module"],
  // { files: ["src/**/*.ts"], languageOptions: PROJECT },
  // { files: ["test/**/*.ts"], ...tseslint.configs.disableTypeChecked },
  // {
  //   files: [".config/*.ts"],
  //   languageOptions: PROJECT,
  //   rules: {
  //     "@typescript-eslint/typedef": ["error", {
  //       arrayDestructuring: true,
  //       arrowParameter: true,
  //       objectDestructuring: true,
  //       parameter: true,
  //       variableDeclaration: true,
  //     }],
  //   },
  // },
  // {
  //   files: TS_FILES,
  //   plugins: { jsdoc, tsdoc },
  //   settings: { jsdoc: { mode: "typescript" } },
  //   rules: {
  //     "jsdoc/check-alignment": "error",
  //     "jsdoc/check-indentation": "error",
  //     "jsdoc/check-param-names": "off",
  //     "jsdoc/check-types": "off",
  //     "jsdoc/require-jsdoc": ["error", {
  //       require: Object.fromEntries(JSDOC_REQUIRED_NODES.map((node: string) => [node, false])),
  //       contexts: [
  //         "FunctionDeclaration",
  //         "ClassDeclaration",
  //         "MethodDefinition",
  //         "VariableDeclaration > VariableDeclarator > ArrowFunctionExpression",
  //         "VariableDeclaration > VariableDeclarator > FunctionExpression",
  //       ],
  //     }],
  //     "jsdoc/require-param": ["error", { checkDestructured: false, checkDestructuredRoots: false }],
  //     "jsdoc/require-param-type": "off",
  //     "jsdoc/require-returns": "error",
  //     "jsdoc/require-returns-type": "off",
  //     "jsdoc/valid-types": "off",
  //     "tsdoc/syntax": "error",
  //   },
  // },
  // {
  //   files: ["**/*.ts"],
  //   plugins: { unicorn },
  //   rules: {
  //     "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports", fixStyle: "inline-type-imports" }],
  //     "@typescript-eslint/no-inferrable-types": "off",
  //     "array-bracket-spacing": ["error", "never"],
  //     "arrow-spacing": "error",
  //     "comma-dangle": ["error", "always-multiline"],
  //     complexity: ["error", { max: 7 }],
  //     "eol-last": ["error", "always"],
  //     "keyword-spacing": "error",
  //     "no-multiple-empty-lines": ["error", { max: 1, maxEOF: 0 }],
  //     "no-trailing-spaces": "error",
  //     "no-unused-private-class-members": "error",
  //     "object-curly-spacing": ["error", "always"],
  //     "padded-blocks": ["error", "never"],
  //     "padding-line-between-statements": ["error", ...PADDING.map(([blankLine, prev, next]: PaddingRule) => ({ blankLine, prev, next }))],
  //     "space-before-blocks": "error",
  //     "space-infix-ops": "error",
  //     ...Object.fromEntries(UNICORN_RULES.map((rule: string) => [`unicorn/${rule}`, "error"])),
  //   },
  // },
  // {
  //   files: ["test/**/*.ts"],
  //   rules: { ...TEST_RULES, "n/no-missing-import": "off" },
  // },
  // {
  //   files: ["**/*.ts"],
  //   rules: {
  //     "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
  //   },
  // },
  // { files: ["src/**/*.ts"], rules: { "n/no-sync": "error" } },
]);
