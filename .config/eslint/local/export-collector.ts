import type { AST } from 'eslint';
import { bindingPatternNames } from './binding-pattern-names.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

type NamedExport = Extract<AST.Program['body'][number], { readonly type: 'ExportNamedDeclaration' }>;

type VariableDeclaration = Extract<AST.Program['body'][number], { readonly type: 'VariableDeclaration' }>;

type ExportDeclaration = NonNullable<NamedExport['declaration']>;

type ExportSpecifier = NamedExport['specifiers'][number];

interface ModuleExports {
  readonly invalidDefaultExport: boolean;
  readonly names: readonly string[];
  readonly wildcardExport: boolean;
}

/**
 * Extracts exported names from one named export declaration.
 *
 * @param declaration The declaration input.
 * @returns The resulting value.
 */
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

/**
 * Resolves one export specifier's exported name.
 *
 * @param specifier The specifier input.
 * @returns The resulting value.
 */
const specifierExportedName = (specifier: Ro<ExportSpecifier>): string | null => {
  const { exported } = specifier;
  if (exported.type === 'Identifier') {
    return exported.name;
  }
  return typeof exported.value === 'string' ? exported.value : null;
};

/**
 * Collects top-level exports and const bindings for one module.
 */
export class ExportCollector {
  private readonly constNames: Set<string> = new Set<string>();

  private invalidDefaultExport = false;

  private readonly names: string[] = [];

  private wildcardExport = false;

  /**
   * Collects all top-level exports of a module.
   *
   * @param program The program input.
   * @returns The resulting value.
   */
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

  /**
   * Collects one top-level variable declaration's const bindings.
   *
   * @param statement The statement input.
   */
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

  /**
   * Records one resolved default export name.
   *
   * @param name The name input.
   */
  private addDefaultName(name: string | null): void {
    if (name === null || !this.constNames.has(name)) {
      this.invalidDefaultExport = true;
      return;
    }
    this.names.push(name);
  }

  /**
   * Collects exports from one named export statement.
   *
   * @param statement The statement input.
   */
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

  /**
   * Collects one top-level program statement.
   *
   * @param statement The statement input.
   */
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
