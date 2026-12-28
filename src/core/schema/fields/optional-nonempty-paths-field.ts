import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { StringArrayField } from './string-array-field.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional path list field requiring at least one item when present. */
export class OptionalNonemptyPathsField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder.optional(new StringArrayField(builder).build()));
  }
}
