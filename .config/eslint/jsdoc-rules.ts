import { JSDOC_RULES_A } from './jsdoc-rules-a.js';
import { JSDOC_RULES_B } from './jsdoc-rules-b.js';
import { JSDOC_RULES_C } from './jsdoc-rules-c.js';
import type { RuleRow } from './rule-row.js';

/**
 * JSDoc rule overrides.
 */
export const JSDOC_RULES: readonly RuleRow[] = [
  ...JSDOC_RULES_A,
  ...JSDOC_RULES_B,
  ...JSDOC_RULES_C,
];
