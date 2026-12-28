import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional quiet-headers flag field. */
export class QuietHeadersField extends OptionalFlagField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Never print file headers (`-q`).');
  }
}
