import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional verbose-headers flag field. */
export class VerboseHeadersField extends OptionalFlagField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Always print file headers (`-v`).');
  }
}
