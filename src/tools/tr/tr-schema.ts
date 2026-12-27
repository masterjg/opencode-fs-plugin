import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the tr tool. */
export class TrSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        complement: new OptionalFlagField(builder, 'Use the complement of set1 (`-c`).').build(),
        delete: new OptionalFlagField(builder, 'Delete characters in set1 (`-d`).').build(),
        paths: new OptionalStringArrayField(
          builder,
          'Files to read. Omit to read stdin.',
        ).build(),
        set1: builder.string({ description: 'Source character set.' }),
        set2: builder.optional(builder.string({ description: 'Replacement character set.' })),
        squeeze: new OptionalFlagField(builder, 'Squeeze repeated characters (`-s`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
