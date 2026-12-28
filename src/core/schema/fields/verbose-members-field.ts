import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional verbose-members flag field. */
export class VerboseMembersField extends OptionalFlagField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'List processed members (`-v`).');
  }
}
