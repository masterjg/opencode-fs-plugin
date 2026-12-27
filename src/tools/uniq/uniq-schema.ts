import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema for the uniq tool. */
export class UniqSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        count: new OptionalFlagField(builder, 'Prefix each line with its count (`-c`).').build(),
        ignoreCase: new OptionalFlagField(builder, 'Fold case (`-i`).').build(),
        paths: new ReadPathsField(builder).build(),
        repeated: new OptionalFlagField(builder, 'Only print repeated lines (`-d`).').build(),
        skipChars: builder.optional(builder.integer({
          description: 'Skip characters when comparing (`-s`).',
          minimum: ZERO,
        })),
        skipFields: builder.optional(builder.integer({
          description: 'Skip fields when comparing (`-f`).',
          minimum: ZERO,
        })),
        uniqueOnly: new OptionalFlagField(builder, 'Only print unique lines (`-u`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the uniq input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
