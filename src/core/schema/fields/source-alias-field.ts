import { OptionalAliasField } from './optional-alias-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional singular source alias field. */
export class SourceAliasField implements SchemaField {
  private readonly delegate: OptionalAliasField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalAliasField(
      builder,
      'Alias for a single element of `sources`.',
    );
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
