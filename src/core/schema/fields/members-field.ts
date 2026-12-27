import { OptionalStringArrayField } from './optional-string-array.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional archive member filter field. */
export class MembersField implements SchemaField {
  private readonly delegate: OptionalStringArrayField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalStringArrayField(builder, 'Only these members.');
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
