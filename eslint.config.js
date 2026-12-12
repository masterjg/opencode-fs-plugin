import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import n from "eslint-plugin-n";
import unicorn from "eslint-plugin-unicorn";
import tsdoc from "eslint-plugin-tsdoc";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const UNICORN_RULES = ["prefer-array-flat-map", "prefer-at", "prefer-date-now", "prefer-default-parameters", "prefer-includes", "prefer-logical-operator-over-ternary", "prefer-math-trunc", "prefer-negative-index", "prefer-node-protocol", "prefer-number-properties", "prefer-object-from-entries", "prefer-optional-catch-binding", "prefer-spread", "prefer-string-repeat", "prefer-string-replace-all", "prefer-type-error"];
const configDir = dirname(fileURLToPath(import.meta.url));
const TS_FILES = ["src/**/*.ts", "test/**/*.ts", "*.config.js", "*.config.ts", ".config/*.ts"];
const PROJECT = { parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: configDir } };
const PADDING = [["always", "import", "*"], ["any", "import", "import"], ["always", "*", "function"], ["always", "function", "*"], ["always", "*", "class"], ["always", "class", "*"]];
const JSDOC_REQUIRED_NODES = ["ArrowFunctionExpression", "ClassDeclaration", "ClassExpression", "FunctionDeclaration", "FunctionExpression", "MethodDefinition"];
const SYNC_MESSAGE = "Use the async filesystem or process API.";
const SYNC_SELECTORS = ["property.name", "name"].map((callee) => ({ selector: `CallExpression[callee.${callee}=/Sync$/]`, message: SYNC_MESSAGE }));
const TEST_RULES = { "no-restricted-syntax": ["error", ...SYNC_SELECTORS] };

/**
 * ESLint configuration for the plugin.
 *
 */
// @public
export default defineConfig([
  { ignores: ["tmp/**", "node_modules/**", ".npm-cache/**"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  n.configs["flat/recommended-module"],
  { files: ["src/**/*.ts"], languageOptions: PROJECT },
  { files: ["test/**/*.ts"], ...tseslint.configs.disableTypeChecked },
  { files: ["*.js", "*.mjs", "*.ts", ".config/*.ts"], languageOptions: PROJECT },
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
        require: Object.fromEntries(JSDOC_REQUIRED_NODES.map((node) => [node, false])),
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
    files: ["**/*.{js,mjs,ts}"],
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
      "padding-line-between-statements": ["error", ...PADDING.map(([blankLine, prev, next]) => ({ blankLine, prev, next }))],
      "space-before-blocks": "error",
      "space-infix-ops": "error",
      ...Object.fromEntries(UNICORN_RULES.map((rule) => [`unicorn/${rule}`, "error"])),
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
