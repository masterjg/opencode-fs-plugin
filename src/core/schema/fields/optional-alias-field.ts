import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional singular alias string field with optional non-empty constraint. */
export class OptionalAliasField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(
    builder: Ro<SchemaBuilder>,
    description: string,
    minLength: boolean = true,
  ) {
    this.schema = minLength
      ? builder.optional(builder.string({ description, minLength: ONE }))
      : builder.optional(builder.string({ description }));
  }

  public build(): TSchema {
    return this.schema;
  }
}
