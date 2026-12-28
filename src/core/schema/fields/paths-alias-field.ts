import { OptionalAliasField } from './optional-alias-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional singular path alias field requiring non-empty content. */
export class PathsAliasField extends OptionalAliasField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder, 'Alias for a single element of `paths`.');
  }
}
