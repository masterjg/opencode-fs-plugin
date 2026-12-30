import type { ESLint, Rule } from 'eslint';
import { fileExportSchemaRule } from './file-export-schema-rule.js';
import { noInnerEmptyLinesRule } from './no-inner-empty-lines-rule.js';
import { topLevelConstSpacingRule } from './top-level-const-spacing-rule.js';

const RULE_ENTRIES: readonly (readonly [string, Rule.RuleModule])[] = [
  ['file-export-schema', fileExportSchemaRule],
  ['no-inner-empty-lines', noInnerEmptyLinesRule],
  ['top-level-const-spacing', topLevelConstSpacingRule],
];

/**
 * Local ESLint plugin with project-specific lint rules.
 */
export const LOCAL_PLUGIN: ESLint.Plugin = {
  rules: Object.fromEntries(RULE_ENTRIES),
};
