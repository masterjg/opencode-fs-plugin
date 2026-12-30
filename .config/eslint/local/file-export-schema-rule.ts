import * as path from 'node:path';
import type { AST, Rule } from 'eslint';
import { bindingPatternNames } from './binding-pattern-names.js';
import { createProgramRule } from './create-program-rule.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

const SINGLE_EXPORT_COUNT = 1;

const NO_EXPORT_COUNT = 0;

const FIRST_SYMBOL_INDEX = 0;

const LOWER_TO_UPPER_PATTERN: RegExp = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;

const ACRONYM_PATTERN: RegExp = /(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu;

const UNDERSCORE_PATTERN: RegExp = /_/gu;

type NamedExport = Extract<AST.Program['body'][number], { readonly type: 'ExportNamedDeclaration' }>;

type VariableDeclaration = Extract<AST.Program['body'][number], { readonly type: 'VariableDeclaration' }>;

type ExportDeclaration = NonNullable<NamedExport['declaration']>;

type ExportSpecifier = NamedExport['specifiers'][number];

interface ModuleExports {
  readonly invalidDefaultExport: boolean;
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

/** Resolves one export specifier's exported name. */
const specifierExportedName = (specifier: Ro<ExportSpecifier>): string | null => {
  const { exported } = specifier;
  if (exported.type === 'Identifier') {
    return exported.name;
  }
  return typeof exported.value === 'string' ? exported.value : null;
};

/** Collects top-level exports and const bindings for one module. */
class ExportCollector {
  private readonly constNames: Set<string> = new Set<string>();

  private invalidDefaultExport = false;

  private readonly names: string[] = [];

  private wildcardExport = false;

  /** Collects all top-level exports of a module. */
  public collect(program: Ro<AST.Program>): ModuleExports {
    for (const statement of program.body) {
      this.collectStatement(statement);
    }
    return {
      invalidDefaultExport: this.invalidDefaultExport,
      names: this.names,
      wildcardExport: this.wildcardExport,
    };
  }

  /** Collects one top-level variable declaration's const bindings. */
  private addConstBindings(statement: Ro<VariableDeclaration>): void {
    if (statement.kind !== 'const') {
      return;
    }
    for (const declarator of statement.declarations) {
      for (const name of bindingPatternNames(declarator.id)) {
        this.constNames.add(name);
      }
    }
  }

  /** Records one resolved default export name. */
  private addDefaultName(name: string | null): void {
    if (name === null || !this.constNames.has(name)) {
      this.invalidDefaultExport = true;
      return;
    }
    this.names.push(name);
  }

  /** Collects exports from one named export statement. */
  private collectNamedExport(statement: Ro<NamedExport>): void {
    const { declaration } = statement;
    if (declaration !== null && typeof declaration !== 'undefined') {
      this.names.push(...declarationNames(declaration));
    }
    for (const specifier of statement.specifiers) {
      const exportedName = specifierExportedName(specifier);
      if (exportedName === 'default') {
        const { local } = specifier;
        this.addDefaultName(local.type === 'Identifier' ? local.name : null);
      } else if (exportedName !== null) {
        this.names.push(exportedName);
      }
    }
  }

  /** Collects one top-level program statement. */
  private collectStatement(statement: Ro<AST.Program['body'][number]>): void {
    if (statement.type === 'VariableDeclaration') {
      this.addConstBindings(statement);
    } else if (statement.type === 'ExportDefaultDeclaration') {
      const { declaration } = statement;
      this.addDefaultName(declaration.type === 'Identifier' ? declaration.name : null);
    } else if (statement.type === 'ExportAllDeclaration') {
      this.wildcardExport = true;
    } else if (statement.type === 'ExportNamedDeclaration') {
      this.collectNamedExport(statement);
    }
  }
}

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

/** Enforces one exported symbol matching the kebab-case filename. */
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
