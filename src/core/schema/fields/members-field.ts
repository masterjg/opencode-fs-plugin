import { OptionalStringArrayField } from './optional-string-array-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional archive member filter field. */
export class MembersField extends OptionalStringArrayField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Only these members.');
  }
}
