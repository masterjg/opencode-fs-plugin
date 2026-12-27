import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional overwrite-output flag field. */
export class OverwriteOutputField implements SchemaField {
  private readonly delegate: OptionalFlagField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalFlagField(builder, 'Overwrite existing output (`-f`).');
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
