import n from "eslint-plugin-n";
import unicorn from "eslint-plugin-unicorn";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";
import { UNICORN_RULES } from "./eslint.unicorn.js";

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
    files: ["src/**/*.ts", "test/**/*.ts", "*.config.js", "*.config.ts", ".config/*.ts"],
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaVersion: "latest", sourceType: "module" },
    },
    plugins: {
      "@typescript-eslint": tseslint.plugin,
      n,
      unicorn,
    },
    rules: {
      ...Object.fromEntries(UNICORN_RULES.map((rule) => [`unicorn/${rule}`, "error"])),
    },
  },
]);
