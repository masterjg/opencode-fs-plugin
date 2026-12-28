import { OptionalAliasField } from './optional-alias-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional singular source alias field. */
export class SourceAliasField extends OptionalAliasField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Alias for a single element of `sources`.');
  }
}
