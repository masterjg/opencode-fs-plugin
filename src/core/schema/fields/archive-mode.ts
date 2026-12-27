import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Archive operation selector field with create, list, and extract choices. */
export class ArchiveModeField implements SchemaField {
  private readonly schema: TSchema;

  public constructor(builder: Ro<SchemaBuilder>, description: string) {
    this.schema = builder.union(
      [
        builder.literal('create'),
        builder.literal('list'),
        builder.literal('extract'),
      ],
      { description },
    );
  }

  public build(): TSchema {
    return this.schema;
  }
}
