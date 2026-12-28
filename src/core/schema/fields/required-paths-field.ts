import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { StringArrayField } from './string-array-field.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Required non-empty path list field. */
export class RequiredPathsField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(new StringArrayField(builder).build());
  }
}
