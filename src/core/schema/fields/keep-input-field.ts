import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional keep-input flag field. */
export class KeepInputField extends OptionalFlagField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Keep the input file (`-k`).');
  }
}
