import { OptionalStringArrayField } from './optional-string-array-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional archive member filter field. */
export class MembersField extends OptionalStringArrayField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Only these members.');
  }
}
