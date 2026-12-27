import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { PathsAliasField } from '@/core/schema/fields/paths-alias-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the tee tool. */
export class TeeSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        append: new OptionalFlagField(builder, 'Append instead of overwriting (`-a`).').build(),
        content: builder.optional(builder.string({
          description: 'Text to write when no stdin is available.',
        })),
        path: new PathsAliasField(builder).build(),
        paths: new OptionalStringArrayField(
          builder,
          'Files to write. Empty means pass through only.',
        ).build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the tee input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
