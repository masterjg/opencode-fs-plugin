import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional string list field with a required non-empty string item schema. */
export class OptionalStringArrayField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(builder: Ro<SchemaBuilder>, description: string) {
    this.schema = builder.optional(builder.array(
      builder.string({ minLength: ONE }),
      { description },
    ));
  }

  public build(): TSchema {
    return this.schema;
  }
}
