import { OptionalAliasField } from './optional-alias-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional singular path alias field requiring non-empty content. */
export class PathsAliasField extends OptionalAliasField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder, 'Alias for a single element of `paths`.');
  }
}
