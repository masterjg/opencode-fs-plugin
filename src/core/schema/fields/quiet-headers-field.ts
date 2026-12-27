import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional quiet-headers flag field. */
export class QuietHeadersField implements SchemaField {
  private readonly delegate: OptionalFlagField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalFlagField(builder, 'Never print file headers (`-q`).');
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
