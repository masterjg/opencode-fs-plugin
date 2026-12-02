import jsdoc from "eslint-plugin-jsdoc";
import n from "eslint-plugin-n";
import unicorn from "eslint-plugin-unicorn";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";

/**
 * Modernization-only ESLint configuration.
 *
 * @public
 */
export default defineConfig([
  {
    ignores: ["tmp/**", "node_modules/**", ".npm-cache/**"],
  },
  {
    files: ["src/**/*.ts", "test/**/*.ts", "*.config.js", "*.config.ts"],
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaVersion: "latest", sourceType: "module" },
    },
    plugins: {
      "@typescript-eslint": tseslint.plugin,
      jsdoc,
      n,
      unicorn,
    },
    rules: {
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
      "unicorn/prefer-object-from-entries": "error",
      "unicorn/prefer-optional-catch-binding": "error",
      "unicorn/prefer-spread": "error",
      "unicorn/prefer-string-repeat": "error",
      "unicorn/prefer-string-replace-all": "error",
      "unicorn/prefer-type-error": "error",
    },
  },
]);
