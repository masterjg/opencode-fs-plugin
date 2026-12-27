import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional keep-input flag field. */
export class KeepInputField implements SchemaField {
  private readonly delegate: OptionalFlagField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalFlagField(builder, 'Keep the input file (`-k`).');
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
