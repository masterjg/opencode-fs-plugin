import type { Linter } from "eslint";

const MAX_LINE_LENGTH = 120;

/**
 * Stylistic ESLint rule entries.
 *
 * @public
 */
export const STYLISTIC_RULES: readonly (readonly [string, Linter.RuleEntry])[] = [
  ["@stylistic/brace-style", ["error", "1tbs", { allowSingleLine: false }]],
  ["@stylistic/max-len", ["error", { code: MAX_LINE_LENGTH }]],
  ["@stylistic/quote-props", ["error", "as-needed"]],
  ["@stylistic/semi", ["error", "always"]],
];
