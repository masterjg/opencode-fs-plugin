import { ConfiguredSchemaField } from './configured-schema-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Archive operation selector field with create, list, and extract choices. */
export class ArchiveModeField extends ConfiguredSchemaField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>, description: string) {
    super(builder.union(
      [
        builder.literal('create'),
        builder.literal('list'),
        builder.literal('extract'),
      ],
      { description },
    ));
  }
}
