import { OptionalStringArrayField } from './optional-string-array-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional input path list field for stdin-capable readers. */
export class ReadPathsField extends OptionalStringArrayField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Files to read. Omit to read stdin.');
  }
}
