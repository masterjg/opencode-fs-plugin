import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import { StringArrayField } from './string-array-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional path list field requiring at least one item when present. */
export class OptionalNonemptyPathsField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.schema = builder.optional(new StringArrayField(builder).build());
  }

  public build(): TSchema {
    return this.schema;
  }
}
