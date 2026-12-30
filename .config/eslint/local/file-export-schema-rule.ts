import * as path from 'node:path';
import type { AST, Rule } from 'eslint';
import { createProgramRule } from './create-program-rule.js';
import { ExportCollector } from './export-collector.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

const SINGLE_EXPORT_COUNT = 1;

const NO_EXPORT_COUNT = 0;

const FIRST_SYMBOL_INDEX = 0;

const LOWER_TO_UPPER_PATTERN: RegExp = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;

const ACRONYM_PATTERN: RegExp = /(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu;

const UNDERSCORE_PATTERN: RegExp = /_/gu;

/**
 * Converts an exported symbol name to its expected kebab-case filename stem.
 *
 * @param symbol The symbol input.
 * @returns The resulting value.
 */
const kebab = (symbol: string): string => symbol
  .replace(LOWER_TO_UPPER_PATTERN, '$<lower>-$<upper>')
  .replace(ACRONYM_PATTERN, '$<acronym>-$<word>')
  .replace(UNDERSCORE_PATTERN, '-')
  .toLowerCase();

/**
 * Reports a filename mismatch for one exported symbol.
 *
 * @param context The context input.
 * @param program The program input.
 * @param symbol The symbol input.
 */
const reportFilename = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
  symbol: string,
): void => {
  const filename = path.basename(context.filename, path.extname(context.filename));
  if (kebab(symbol) !== filename) {
    context.report({
      data: { filename, symbol },
      messageId: 'filename',
      node: program,
    });
  }
};

/**
 * Checks one module against the file export schema.
 *
 * @param context The context input.
 * @param program The program input.
 */
const checkModule = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
): void => {
  const exported = new ExportCollector().collect(program);
  if (exported.invalidDefaultExport) {
    context.report({ messageId: 'defaultExportConst', node: program });
    return;
  }
  if (exported.wildcardExport) {
    context.report({ messageId: 'wildcardExport', node: program });
    return;
  }
  if (exported.names.length === NO_EXPORT_COUNT) {
    return;
  }
  if (exported.names.length !== SINGLE_EXPORT_COUNT) {
    context.report({
      data: { count: String(exported.names.length) },
      messageId: 'singleExport',
      node: program,
    });
    return;
  }
  reportFilename(
    context,
    program,
    exported.names[FIRST_SYMBOL_INDEX] ?? '',
  );
};

/**
 * Enforces one exported symbol matching the kebab-case filename.
 */
export const fileExportSchemaRule: Rule.RuleModule = createProgramRule(
  {
    description: 'Enforce one exported symbol matching the kebab-case filename.',
    messages: {
      defaultExportConst: 'Default exports must reference a top-level const declared before the export.',
      filename: 'Exported symbol "{{symbol}}" does not match kebab-case filename "{{filename}}".',
      singleExport: 'Expected exactly one exported symbol, found {{count}}.',
      wildcardExport: 'Wildcard exports are not allowed in schema-scoped modules.',
    },
    type: 'problem',
  },
  checkModule,
);
