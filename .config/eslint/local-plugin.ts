import type { ESLint, Rule } from 'eslint';
import { noInnerEmptyLinesRule } from './no-inner-empty-lines-rule.js';
import { topLevelConstSpacingRule } from './top-level-const-spacing-rule.js';

const RULE_ENTRIES: readonly (readonly [string, Rule.RuleModule])[] = [
  ['no-inner-empty-lines', noInnerEmptyLinesRule],
  ['top-level-const-spacing', topLevelConstSpacingRule],
];

/** Local ESLint plugin with statement spacing rules. */
export const LOCAL_PLUGIN: ESLint.Plugin = {
  rules: Object.fromEntries(RULE_ENTRIES),
};
