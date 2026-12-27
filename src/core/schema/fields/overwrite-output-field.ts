import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional overwrite-output flag field. */
export class OverwriteOutputField extends OptionalFlagField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Overwrite existing output (`-f`).');
  }
}
