import { OptionalStringArrayField } from './optional-string-array-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional input path list field for stdin-capable readers. */
export class ReadPathsField extends OptionalStringArrayField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Files to read. Omit to read stdin.');
  }
}
