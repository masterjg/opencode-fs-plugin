import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional boolean flag schema field. */
export class OptionalFlagField extends ConfiguredSchemaField {
  public constructor(builder: Ro<SchemaBuilder>, description: string) {
    super(builder.optional(builder.boolean({ description })));
  }
}
