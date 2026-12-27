import { FsError } from '../support/errors/fs-error.js';
import { MutableSchemaParameterCopier } from './mutable-schema-parameter-copier.js';
import { ONE } from '../support/numbers/one.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SchemaParameterCopier } from './schema-parameter-copier.js';
import type { SchemaParser } from '../contracts/schema-parser.js';
import type { TSchema } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { ValueError } from '@sinclair/typebox/errors';
import { ZERO } from '../support/numbers/zero.js';

const { Check: checkSchema, Errors: schemaErrors } = Value;

/** Validates raw input against TypeBox schemas with stable FsError labels. */
export class TypeBoxSchemaParser implements SchemaParser {
  private readonly check: typeof checkSchema = checkSchema;

  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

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
      .slice(ZERO, ONE)
      .map((first: Ro<ValueError>): string => `: ${first.path}: ${first.message}`)
      .join('');
    throw new FsError(`Invalid ${label}${details}`, 'invalid');
  }

  private matches<T>(
    schema: Ro<TSchema & { readonly parsedType?: T }>,
    raw: unknown,
  ): raw is T {
    return this.check(this.copier.copy(schema), raw);
  }
}
