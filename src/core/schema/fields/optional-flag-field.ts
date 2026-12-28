import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional boolean flag schema field. */
export class OptionalFlagField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>, description: string) {
    super(builder.optional(builder.boolean({ description })));
  }
}
