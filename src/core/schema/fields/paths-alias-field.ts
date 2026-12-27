import { OptionalAliasField } from './optional-alias-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional singular path alias field requiring non-empty content. */
export class PathsAliasField implements SchemaField {
  private readonly delegate: OptionalAliasField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalAliasField(
      builder,
      'Alias for a single element of `paths`.',
    );
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
