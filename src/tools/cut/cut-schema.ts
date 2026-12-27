import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the cut tool. */
export class CutSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        bytes: builder.optional(builder.string({ description: 'Byte list (`-b`).' })),
        characters: builder.optional(builder.string({ description: 'Character list (`-c`).' })),
        complement: new OptionalFlagField(
          builder,
          'Select the complement (`--complement`).',
        ).build(),
        delimiter: builder.optional(builder.string({
          description: 'Input field delimiter (`-d`). Default: tab.',
        })),
        fields: builder.optional(builder.string({
          description: 'Field list, e.g. 1,3-5 (`-f`).',
        })),
        onlyDelimited: new OptionalFlagField(
          builder,
          'Print lines without the delimiter unchanged (`-s`).',
        ).build(),
        outputDelimiter: builder.optional(builder.string({
          description: 'Output field delimiter (`--output-delimiter`).',
        })),
        paths: new ReadPathsField(builder).build(),
      },
      { additionalProperties: false },
    );
  }
}
