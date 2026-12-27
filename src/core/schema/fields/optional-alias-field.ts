import { ConfiguredSchemaField } from './configured-schema-field.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional singular alias string field with optional non-empty constraint. */
export class OptionalAliasField extends ConfiguredSchemaField {
  public constructor(
    builder: Ro<SchemaBuilder>,
    description: string,
    minLength: boolean = true,
  ) {
    super(minLength
      ? builder.optional(builder.string({ description, minLength: ONE }))
      : builder.optional(builder.string({ description })));
  }
}
