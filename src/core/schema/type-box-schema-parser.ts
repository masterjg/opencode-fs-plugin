import { FsError } from '@/core/errors/fs-error.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SchemaParser } from '@/core/contracts/schema-parser.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TSchema } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { ValueError } from '@sinclair/typebox/errors';

const { Check: checkSchema, Errors: schemaErrors } = Value;

/**
 * Validates raw input against TypeBox schemas with stable FsError labels.
 */
export class TypeBoxSchemaParser implements SchemaParser {
  private readonly check: typeof checkSchema = checkSchema;

  private readonly copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier();

  /**
   * Parses the configured value.
   *
   * @param schema The schema input.
   * @param raw The raw input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public parse<T>(
    schema: Ro<TSchema & { readonly parsedType?: T }>,
    raw: unknown,
    label: string,
  ): T {
    const checkedSchema: TSchema = this.copier.copy(schema);
    if (this.matches<T>(checkedSchema, raw)) {
      return raw;
    }
    const details: string = Array.from(schemaErrors(checkedSchema, raw))
      .slice(SequenceIndexes.first, SequenceIndexes.next)
      .map((first: Ro<ValueError>): string => `: ${first.path}: ${first.message}`)
      .join('');
    throw new FsError(`Invalid ${label}${details}`, 'invalid');
  }

  /**
   * Handles the matches operation.
   *
   * @param schema The schema input.
   * @param raw The raw input.
   * @returns The resulting value.
   */
  private matches<T>(
    schema: Ro<TSchema & { readonly parsedType?: T }>,
    raw: unknown,
  ): raw is T {
    return this.check(this.copier.copy(schema), raw);
  }
}
