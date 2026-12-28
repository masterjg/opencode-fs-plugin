import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional recursive-copy flag field. */
export class RecursiveCopyField extends OptionalFlagField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Copy directories recursively (`-r`, `-R`).');
  }
}
