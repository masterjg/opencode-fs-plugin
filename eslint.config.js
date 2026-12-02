import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import n from "eslint-plugin-n";
import unicorn from "eslint-plugin-unicorn";
import tsdoc from "eslint-plugin-tsdoc";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const configDir = dirname(fileURLToPath(import.meta.url));

/**
 * ESLint configuration for the plugin.
 *
 * @public
 */
export default defineConfig([
  {
    ignores: ["tmp/**", "node_modules/**", ".npm-cache/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  n.configs["flat/recommended-module"],
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json"],
        tsconfigRootDir: configDir,
      },
    },
  },
  {
    files: ["test/**/*.ts"],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ["scripts/**/*.mjs"],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ["*.js", "*.mjs", "*.ts"],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json"],
        tsconfigRootDir: configDir,
      },
    },
  },
  {
    files: ["src/**/*.ts", "test/**/*.ts", "scripts/**/*.mjs", "*.config.js", "*.config.ts"],
    plugins: { jsdoc },
    settings: { jsdoc: { mode: "typescript" } },
    rules: {
      "jsdoc/check-alignment": "error",
      "jsdoc/check-indentation": "error",
      "jsdoc/check-param-names": "off",
      "jsdoc/check-tag-names": ["error", { definedTags: ["primary", "public"] }],
      "jsdoc/check-types": "off",
      "jsdoc/require-jsdoc": [
        "error",
        {
          require: {
            ArrowFunctionExpression: false,
            ClassDeclaration: false,
            ClassExpression: false,
            FunctionDeclaration: false,
            FunctionExpression: false,
            MethodDefinition: false,
          },
          contexts: [
            "FunctionDeclaration",
            "ClassDeclaration",
            "MethodDefinition",
            "VariableDeclaration > VariableDeclarator > ArrowFunctionExpression",
            "VariableDeclaration > VariableDeclarator > FunctionExpression",
          ],
        },
      ],
      "jsdoc/require-param": [
        "error",
        { checkDestructured: false, checkDestructuredRoots: false },
      ],
      "jsdoc/require-param-type": "off",
      "jsdoc/require-returns": "error",
      "jsdoc/require-returns-type": "off",
      "jsdoc/valid-types": "off",
    },
  },
  {
    files: ["src/**/*.ts", "test/**/*.ts", "scripts/**/*.mjs", "*.config.js", "*.config.ts"],
    plugins: { tsdoc },
    rules: {
      "tsdoc/syntax": "error",
    },
  },
  {
    files: ["**/*.{js,mjs,ts}"],
    plugins: { unicorn },
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "array-bracket-spacing": ["error", "never"],
      "arrow-spacing": "error",
      "comma-dangle": ["error", "always-multiline"],
      complexity: ["error", { max: 7 }],
      // Explicit annotations are a project standard (check-standards.mjs).
      "@typescript-eslint/no-inferrable-types": "off",
      "eol-last": ["error", "always"],
      "keyword-spacing": "error",
      "no-multiple-empty-lines": ["error", { max: 1, maxEOF: 0 }],
      "no-trailing-spaces": "error",
      "no-unused-private-class-members": "error",
      "object-curly-spacing": ["error", "always"],
      "padded-blocks": ["error", "never"],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "import", next: "*" },
        { blankLine: "any", prev: "import", next: "import" },
        { blankLine: "always", prev: "*", next: "function" },
        { blankLine: "always", prev: "function", next: "*" },
        { blankLine: "always", prev: "*", next: "class" },
        { blankLine: "always", prev: "class", next: "*" },
      ],
      "space-before-blocks": "error",
      "space-infix-ops": "error",
      "unicorn/prefer-array-flat-map": "error",
      "unicorn/prefer-at": "error",
      "unicorn/prefer-date-now": "error",
      "unicorn/prefer-default-parameters": "error",
      "unicorn/prefer-includes": "error",
      "unicorn/prefer-logical-operator-over-ternary": "error",
      "unicorn/prefer-math-trunc": "error",
      "unicorn/prefer-negative-index": "error",
      "unicorn/prefer-node-protocol": "error",
      "unicorn/prefer-number-properties": "error",
      "unicorn/prefer-optional-catch-binding": "error",
      "unicorn/prefer-spread": "error",
      "unicorn/prefer-string-replace-all": "error",
      "unicorn/prefer-string-repeat": "error",
      "unicorn/prefer-type-error": "error",
      "unicorn/prefer-object-from-entries": "error",
    },
  },
  {
    files: ["test/**/*.ts", "scripts/**/*.mjs"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name=/Sync$/]",
          message: "Use the async filesystem or process API.",
        },
        {
          selector: "CallExpression[callee.name=/Sync$/]",
          message: "Use the async filesystem or process API.",
        },
      ],
    },
  },
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    files: ["src/**/*.ts"],
    rules: {
      "n/no-sync": "error",
    },
  },
]);
