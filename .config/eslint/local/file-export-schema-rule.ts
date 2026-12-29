import * as path from 'node:path';
import type { AST, Rule } from 'eslint';
import { bindingPatternNames } from './binding-pattern-names.js';
import { createProgramRule } from './create-program-rule.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

const SINGLE_EXPORT_COUNT = 1;

const FIRST_SYMBOL_INDEX = 0;

const LOWER_TO_UPPER_PATTERN: RegExp = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;

const ACRONYM_PATTERN: RegExp = /(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu;

const UNDERSCORE_PATTERN: RegExp = /_/gu;

type NamedExport = Extract<AST.Program['body'][number], { readonly type: 'ExportNamedDeclaration' }>;

type ExportDeclaration = NonNullable<NamedExport['declaration']>;

interface ModuleExports {
  readonly defaultExport: boolean;
  readonly names: readonly string[];
  readonly wildcardExport: boolean;
}

/** Extracts exported names from one named export declaration. */
const declarationNames = (declaration: Ro<ExportDeclaration>): readonly string[] => {
  if (declaration.type === 'VariableDeclaration') {
    const names: string[] = [];
    for (const declarator of declaration.declarations) {
      names.push(...bindingPatternNames(declarator.id));
    }
    return names;
  }
  if (!('id' in declaration)) {
    return [];
  }
  return [declaration.id.name];
};

/** Extracts exported names from named export specifiers. */
const specifierNames = (
  specifiers: Ro<NamedExport['specifiers']>,
): readonly string[] => {
  const names: string[] = [];
  for (const specifier of specifiers) {
    const { exported } = specifier;
    if (exported.type === 'Identifier') {
      names.push(exported.name);
    } else if (typeof exported.value === 'string') {
      names.push(exported.value);
    }
  }
  return names;
};

/** Collects exported names from one named export statement. */
const namedExportNames = (statement: Ro<NamedExport>): readonly string[] => {
  const names: string[] = [];
  const { declaration } = statement;
  if (declaration !== null && typeof declaration !== 'undefined') {
    names.push(...declarationNames(declaration));
  }
  names.push(...specifierNames(statement.specifiers));
  return names;
};

/** Collects all top-level exports of a module. */
const collectExports = (program: Ro<AST.Program>): ModuleExports => {
  const names: string[] = [];
  let defaultExport = false;
  let wildcardExport = false;
  for (const statement of program.body) {
    if (statement.type === 'ExportDefaultDeclaration') {
      defaultExport = true;
    } else if (statement.type === 'ExportAllDeclaration') {
      wildcardExport = true;
    } else if (statement.type === 'ExportNamedDeclaration') {
      names.push(...namedExportNames(statement));
    }
  }
  return {
    defaultExport,
    names,
    wildcardExport,
  };
};

/** Converts an exported symbol name to its expected kebab-case filename stem. */
const kebab = (symbol: string): string => symbol
  .replace(LOWER_TO_UPPER_PATTERN, '$<lower>-$<upper>')
  .replace(ACRONYM_PATTERN, '$<acronym>-$<word>')
  .replace(UNDERSCORE_PATTERN, '-')
  .toLowerCase();

/** Reports a filename mismatch for one exported symbol. */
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

/** Checks one module against the file export schema. */
const checkModule = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
): void => {
  const exported = collectExports(program);
  if (exported.defaultExport) {
    context.report({ messageId: 'defaultExport', node: program });
    return;
  }
  if (exported.wildcardExport) {
    context.report({ messageId: 'wildcardExport', node: program });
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

/** Enforces one exported symbol matching the kebab-case filename. */
export const fileExportSchemaRule: Rule.RuleModule = createProgramRule(
  {
    description: 'Enforce one exported symbol matching the kebab-case filename.',
    messages: {
      defaultExport: 'Default exports are not allowed in schema-scoped modules.',
      filename: 'Exported symbol "{{symbol}}" does not match kebab-case filename "{{filename}}".',
      singleExport: 'Expected exactly one exported symbol, found {{count}}.',
      wildcardExport: 'Wildcard exports are not allowed in schema-scoped modules.',
    },
    type: 'problem',
  },
  checkModule,
);
