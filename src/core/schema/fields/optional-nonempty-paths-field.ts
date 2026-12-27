import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import { StringArrayField } from './string-array-field.js';

/** Optional path list field requiring at least one item when present. */
export class OptionalNonemptyPathsField extends ConfiguredSchemaField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder.optional(new StringArrayField(builder).build()));
  }
}
