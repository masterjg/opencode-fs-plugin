import { ConfiguredSchemaField } from './configured-schema-field.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Required non-empty string list schema field. */
export class StringArrayField extends ConfiguredSchemaField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder.array(builder.string({ minLength: ONE }), { minItems: ONE }));
  }
}
