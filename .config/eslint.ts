import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import n from "eslint-plugin-n";
import unicorn from "eslint-plugin-unicorn";
import tsdoc from "eslint-plugin-tsdoc";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";
import type { Linter } from "eslint";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

interface ProjectOptions {
  [key: string]: unknown;
  parserOptions: {
    project: string[];
    tsconfigRootDir: string;
  };
}

interface SyncSelector {
  selector: string;
  message: string;
}

type PaddingRule = readonly [blankLine: "always" | "any" | "never", prev: string, next: string];

const UNICORN_RULES: readonly string[] = ["prefer-array-flat-map", "prefer-at", "prefer-date-now", "prefer-default-parameters", "prefer-includes", "prefer-logical-operator-over-ternary", "prefer-math-trunc", "prefer-negative-index", "prefer-node-protocol", "prefer-number-properties", "prefer-object-from-entries", "prefer-optional-catch-binding", "prefer-spread", "prefer-string-repeat", "prefer-string-replace-all", "prefer-type-error"];
const configDir: string = dirname(dirname(fileURLToPath(import.meta.url)));
const TS_FILES: string[] = ["src/**/*.ts", "test/**/*.ts", ".config/*.ts"];
const PROJECT: ProjectOptions = { parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: configDir } };
const PADDING: readonly PaddingRule[] = [["always", "import", "*"], ["any", "import", "import"], ["always", "*", "function"], ["always", "function", "*"], ["always", "*", "class"], ["always", "class", "*"]];
const JSDOC_REQUIRED_NODES: readonly string[] = ["ArrowFunctionExpression", "ClassDeclaration", "ClassExpression", "FunctionDeclaration", "FunctionExpression", "MethodDefinition"];
const SYNC_MESSAGE: string = "Use the async filesystem or process API.";
const SYNC_SELECTORS: readonly SyncSelector[] = ["property.name", "name"].map((callee: string): SyncSelector => ({ selector: `CallExpression[callee.${callee}=/Sync$/]`, message: SYNC_MESSAGE }));
const TEST_RULES: Linter.RulesRecord = { "no-restricted-syntax": ["error", ...SYNC_SELECTORS] };

/**
 * ESLint configuration for the plugin.
 *
 * @public
 */
export default defineConfig([
  { ignores: ["tmp/**", "node_modules/**", ".npm-cache/**"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  n.configs["flat/recommended-module"],
  { files: ["src/**/*.ts"], languageOptions: PROJECT },
  { files: ["test/**/*.ts"], ...tseslint.configs.disableTypeChecked },
  {
    files: [".config/*.ts"],
    languageOptions: PROJECT,
    rules: {
      "@typescript-eslint/typedef": ["error", {
        arrayDestructuring: true,
        arrowParameter: true,
        objectDestructuring: true,
        parameter: true,
        variableDeclaration: true,
      }],
    },
  },
  {
    files: TS_FILES,
    plugins: { jsdoc, tsdoc },
    settings: { jsdoc: { mode: "typescript" } },
    rules: {
      "jsdoc/check-alignment": "error",
      "jsdoc/check-indentation": "error",
      "jsdoc/check-param-names": "off",
      "jsdoc/check-types": "off",
      "jsdoc/require-jsdoc": ["error", {
        require: Object.fromEntries(JSDOC_REQUIRED_NODES.map((node: string) => [node, false])),
        contexts: [
          "FunctionDeclaration",
          "ClassDeclaration",
          "MethodDefinition",
          "VariableDeclaration > VariableDeclarator > ArrowFunctionExpression",
          "VariableDeclaration > VariableDeclarator > FunctionExpression",
        ],
      }],
      "jsdoc/require-param": ["error", { checkDestructured: false, checkDestructuredRoots: false }],
      "jsdoc/require-param-type": "off",
      "jsdoc/require-returns": "error",
      "jsdoc/require-returns-type": "off",
      "jsdoc/valid-types": "off",
      "tsdoc/syntax": "error",
    },
  },
  {
    files: ["**/*.ts"],
    plugins: { unicorn },
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports", fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-inferrable-types": "off",
      "array-bracket-spacing": ["error", "never"],
      "arrow-spacing": "error",
      "comma-dangle": ["error", "always-multiline"],
      complexity: ["error", { max: 7 }],
      "eol-last": ["error", "always"],
      "keyword-spacing": "error",
      "no-multiple-empty-lines": ["error", { max: 1, maxEOF: 0 }],
      "no-trailing-spaces": "error",
      "no-unused-private-class-members": "error",
      "object-curly-spacing": ["error", "always"],
      "padded-blocks": ["error", "never"],
      "padding-line-between-statements": ["error", ...PADDING.map(([blankLine, prev, next]: PaddingRule) => ({ blankLine, prev, next }))],
      "space-before-blocks": "error",
      "space-infix-ops": "error",
      ...Object.fromEntries(UNICORN_RULES.map((rule: string) => [`unicorn/${rule}`, "error"])),
    },
  },
  {
    files: ["test/**/*.ts"],
    rules: { ...TEST_RULES, "n/no-missing-import": "off" },
  },
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
    },
  },
  { files: ["src/**/*.ts"], rules: { "n/no-sync": "error" } },
]);
