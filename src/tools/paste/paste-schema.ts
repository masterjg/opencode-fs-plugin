import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the paste tool. */
export class PasteSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        delimiters: builder.optional(builder.string({
          description: 'Delimiter cycle. Default: tab.',
        })),
        paths: new ReadPathsField(builder).build(),
        serial: new OptionalFlagField(builder, 'Paste one file at a time (`-s`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the paste input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
