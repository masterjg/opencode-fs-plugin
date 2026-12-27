import { OptionalNonemptyPathsField } from './optional-nonempty-paths-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional copy source list field. */
export class SourcesField implements SchemaField {
  private readonly delegate: OptionalNonemptyPathsField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalNonemptyPathsField(builder);
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
