import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional recursive-copy flag field. */
export class RecursiveCopyField extends OptionalFlagField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Copy directories recursively (`-r`, `-R`).');
  }
}
