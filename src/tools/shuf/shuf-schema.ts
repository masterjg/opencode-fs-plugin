import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the shuf tool. */
export class ShufSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        headCount: builder.optional(builder.integer({
          description: 'Print only this many lines (`-n`).',
          minimum: ONE,
        })),
        paths: new ReadPathsField(builder).build(),
        zeroTerminated: new OptionalFlagField(builder, 'NUL-separated records (`-z`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the shuf input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
