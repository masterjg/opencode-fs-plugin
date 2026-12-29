import * as path from 'node:path';
import type { AST, Rule } from 'eslint';
import { createProgramRule } from './program-rule.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

const SINGLE_EXPORT_COUNT = 1;

const FIRST_SYMBOL_INDEX = 0;

const NAMED_EXPORT_PATTERN: RegExp = new RegExp(
  '^export\\s+(?:(?:declare\\s+)?(?:abstract\\s+)?'
  + '(?:class|interface|type|const|let|var|function|enum)\\s+(?<name>[A-Za-z0-9_$]+)'
  + '|const\\s+\\[(?<destructured>[A-Za-z0-9_$]+)\\])',
  'gmu',
);

const DEFAULT_EXPORT_PATTERN: RegExp = /^export\s+default\b/mu;

const LOWER_TO_UPPER_PATTERN: RegExp = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;

const ACRONYM_PATTERN: RegExp = /(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu;

const UNDERSCORE_PATTERN: RegExp = /_/gu;

/** Extracts the symbols named by top-level export declarations. */
const exportedSymbols = (text: string): readonly string[] => [...text.matchAll(NAMED_EXPORT_PATTERN)]
  .map((match: Ro<RegExpMatchArray>): string => match.groups?.name ?? match.groups?.destructured ?? '');

/** Converts an exported symbol name to its expected kebab-case filename stem. */
const kebab = (symbol: string): string => symbol
  .replace(LOWER_TO_UPPER_PATTERN, '$<lower>-$<upper>')
  .replace(ACRONYM_PATTERN, '$<acronym>-$<word>')
  .replace(UNDERSCORE_PATTERN, '-')
  .toLowerCase();

/** Checks one module against the file export schema. */
const checkModule = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
): void => {
  const text = context.sourceCode.getText();
  const symbols = exportedSymbols(text);
  if (DEFAULT_EXPORT_PATTERN.test(text)) {
    context.report({ messageId: 'defaultExport', node: program });
    return;
  }
  if (symbols.length !== SINGLE_EXPORT_COUNT) {
    context.report({
      data: { count: String(symbols.length) },
      messageId: 'singleExport',
      node: program,
    });
    return;
  }
  const symbol = symbols[FIRST_SYMBOL_INDEX] ?? '';
  const filename = path.basename(context.filename, path.extname(context.filename));
  if (kebab(symbol) !== filename) {
    context.report({
      data: { filename, symbol },
      messageId: 'filename',
      node: program,
    });
  }
};

/** Enforces one exported symbol matching the kebab-case filename. */
export const fileExportSchemaRule: Rule.RuleModule = createProgramRule(
  {
    description: 'Enforce one exported symbol matching the kebab-case filename.',
    messages: {
      defaultExport: 'Default exports are not allowed in schema-scoped modules.',
      filename: 'Exported symbol "{{symbol}}" does not match kebab-case filename "{{filename}}".',
      singleExport: 'Expected exactly one exported symbol, found {{count}}.',
    },
    type: 'problem',
  },
  checkModule,
);
