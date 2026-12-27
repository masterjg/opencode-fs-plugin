import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import { StringArrayField } from './string-array-field.js';

/** Required non-empty path list field. */
export class RequiredPathsField extends ConfiguredSchemaField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(new StringArrayField(builder).build());
  }
}
