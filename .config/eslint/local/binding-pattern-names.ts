import type { AST } from 'eslint';
import { CollectionSizes } from '../../../src/core/collection-sizes.js';
import type { Ro } from '../../../src/core/readonly/ro.js';

type ProgramStatement = AST.Program['body'][number];

type NamedExport = Extract<ProgramStatement, { readonly type: 'ExportNamedDeclaration' }>;

type ExportDeclaration = NonNullable<NamedExport['declaration']>;

type VariableDeclarationNode = Extract<ExportDeclaration, { readonly type: 'VariableDeclaration' }>;

type BindingPattern = VariableDeclarationNode['declarations'][number]['id'];

type ObjectPatternNode = Extract<BindingPattern, { readonly type: 'ObjectPattern' }>;

type ArrayPatternNode = Extract<BindingPattern, { readonly type: 'ArrayPattern' }>;

/**
 * Extracts binding patterns from object-pattern properties.
 *
 * @param properties The properties input.
 * @returns The resulting value.
 */
const objectPatternChildren = (
  properties: Ro<ObjectPatternNode['properties']>,
): readonly Ro<BindingPattern>[] => {
  const children: Ro<BindingPattern>[] = [];
  for (const property of properties) {
    if (property.type === 'Property') {
      children.push(property.value);
    } else {
      children.push(property.argument);
    }
  }
  return children;
};

/**
 * Extracts non-null binding patterns from array-pattern elements.
 *
 * @param pattern The pattern input.
 * @returns The resulting value.
 */
const arrayPatternChildren = (
  pattern: Ro<ArrayPatternNode>,
): readonly Ro<BindingPattern>[] => {
  const children: Ro<BindingPattern>[] = [];
  for (const element of pattern.elements) {
    if (element !== null) {
      children.push(element);
    }
  }
  return children;
};

/**
 * Returns nested patterns contained directly by one binding pattern.
 *
 * @param pattern The pattern input.
 * @returns The resulting value.
 */
const bindingChildren = (pattern: Ro<BindingPattern>): readonly Ro<BindingPattern>[] => {
  if (pattern.type === 'ArrayPattern') {
    return arrayPatternChildren(pattern);
  }
  if (pattern.type === 'ObjectPattern') {
    return objectPatternChildren(pattern.properties);
  }
  if (pattern.type === 'RestElement') {
    return [pattern.argument];
  }
  if (pattern.type === 'AssignmentPattern') {
    return [pattern.left];
  }
  return [];
};

/**
 * Collects all identifier names bound by a destructuring pattern.
 *
 * @param start The start input.
 * @returns The resulting value.
 */
export const bindingPatternNames = (start: Ro<BindingPattern>): readonly string[] => {
  const names: string[] = [];
  const pending: Ro<BindingPattern>[] = [start];
  while (pending.length > CollectionSizes.empty) {
    const pattern = pending.pop();
    if (typeof pattern === 'undefined') {
      continue;
    }
    if (pattern.type === 'Identifier') {
      names.push(pattern.name);
    }
    pending.push(...bindingChildren(pattern));
  }
  return names;
};
