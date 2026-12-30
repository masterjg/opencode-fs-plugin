import type { RuleRow } from './rule-row.js';
import { TYPESCRIPT_RULES_A } from './typescript-rules-a.js';
import { TYPESCRIPT_RULES_B } from './typescript-rules-b.js';

/**
 * TypeScript ESLint rule entries.
 */
export const TYPESCRIPT_RULES: readonly RuleRow[] = [
  ...TYPESCRIPT_RULES_A,
  ...TYPESCRIPT_RULES_B,
];
