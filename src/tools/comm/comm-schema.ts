import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the comm tool. */
export class CommSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        left: builder.string({
          description: 'First sorted file.',
          minLength: ONE,
        }),
        outputDelimiter: builder.optional(builder.string({
          description: 'Column separator. Default: tab.',
        })),
        right: builder.string({
          description: 'Second sorted file.',
          minLength: ONE,
        }),
        suppress1: new OptionalFlagField(builder, 'Suppress column 1 (`-1`).').build(),
        suppress2: new OptionalFlagField(builder, 'Suppress column 2 (`-2`).').build(),
        suppress3: new OptionalFlagField(builder, 'Suppress column 3 (`-3`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the comm input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
