import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Required non-empty string list schema field. */
export class StringArrayField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.schema = builder.array(
      builder.string({ minLength: ONE }),
      { minItems: ONE },
    );
  }

  public build(): TSchema {
    return this.schema;
  }
}
