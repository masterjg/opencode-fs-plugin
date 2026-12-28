import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional verbose-headers flag field. */
export class VerboseHeadersField extends OptionalFlagField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Always print file headers (`-v`).');
  }
}
