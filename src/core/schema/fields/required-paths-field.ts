import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import { StringArrayField } from './string-array-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Required non-empty path list field. */
export class RequiredPathsField implements SchemaField {
  private readonly delegate: StringArrayField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new StringArrayField(builder);
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
