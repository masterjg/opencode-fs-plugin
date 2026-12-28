import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional overwrite-output flag field. */
export class OverwriteOutputField extends OptionalFlagField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Overwrite existing output (`-f`).');
  }
}
