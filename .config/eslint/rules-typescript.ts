import type { RuleRow } from './rule-data.js';
import { TYPESCRIPT_RULES_A } from './rules-typescript-a.js';
import { TYPESCRIPT_RULES_B } from './rules-typescript-b.js';

/** TypeScript ESLint rule entries. */
export const TYPESCRIPT_RULES: readonly RuleRow[] = [
  ...TYPESCRIPT_RULES_A,
  ...TYPESCRIPT_RULES_B,
];
