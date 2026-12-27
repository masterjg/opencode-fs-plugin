import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional quiet-headers flag field. */
export class QuietHeadersField extends OptionalFlagField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Never print file headers (`-q`).');
  }
}
