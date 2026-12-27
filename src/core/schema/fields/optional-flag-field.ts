import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional boolean flag schema field. */
export class OptionalFlagField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(builder: Ro<SchemaBuilder>, description: string) {
    this.schema = builder.optional(builder.boolean({ description }));
  }

  public build(): TSchema {
    return this.schema;
  }
}
