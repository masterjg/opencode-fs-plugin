import { ConfiguredSchemaField } from './configured-schema-field.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Required non-empty string list schema field. */
export class StringArrayField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder.array(builder.string({ minLength: ONE }), { minItems: ONE }));
  }
}
