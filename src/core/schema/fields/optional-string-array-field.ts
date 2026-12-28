import { ConfiguredSchemaField } from './configured-schema-field.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional string list field with a required non-empty string item schema. */
export class OptionalStringArrayField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>, description: string) {
    super(builder.optional(builder.array(builder.string({ minLength: ONE }), { description })));
  }
}
