import { FsError } from '../support/errors/fs-error.js';
import { ONE } from '../support/numbers/one.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SchemaParser } from '../contracts/schema-parser.js';
import type { TSchema } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { ValueError } from '@sinclair/typebox/errors';
import { ZERO } from '../support/numbers/zero.js';

const { Check: checkSchema, Errors: schemaErrors } = Value;

/** Validates raw input against TypeBox schemas with stable FsError labels. */
export class TypeBoxSchemaParser implements SchemaParser {
  private readonly emptyParams: readonly unknown[] = [];

  public parse(schema: Ro<TSchema>, raw: unknown, label: string): unknown {
    const checkedSchema: TSchema = this.mutableSchema(schema);
    if (checkSchema(checkedSchema, raw)) {
      return raw;
    }
    const details: string = Array.from(schemaErrors(checkedSchema, raw))
      .slice(ZERO, ONE)
      .map((first: Ro<ValueError>): string => `: ${first.path}: ${first.message}`)
      .join('');
    throw new FsError(`Invalid ${label}${details}`, 'invalid');
  }

  private mutableSchema(schema: Ro<TSchema>): TSchema {
    const params: unknown = schema.params;
    const copied: unknown[] = Array.isArray(params)
      ? params.map((item: unknown): unknown => item)
      : [...this.emptyParams];
    return { ...schema, params: copied };
  }
}
