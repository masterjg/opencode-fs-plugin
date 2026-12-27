import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional recursive-copy flag field. */
export class RecursiveCopyField implements SchemaField {
  private readonly delegate: OptionalFlagField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalFlagField(
      builder,
      'Copy directories recursively (`-r`, `-R`).',
    );
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
