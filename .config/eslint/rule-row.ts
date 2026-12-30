import type { Linter } from 'eslint';

/**
 * One validated ESLint rule row.
 */
export type RuleRow = readonly [string, Linter.RuleEntry];
