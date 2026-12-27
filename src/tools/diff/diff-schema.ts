import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema for the diff tool. */
export class DiffSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        brief: new OptionalFlagField(builder, 'Only report whether files differ (`-q`).').build(),
        exclude: new OptionalStringArrayField(builder, 'Exclude globs for directories.').build(),
        ignoreCase: new OptionalFlagField(builder, 'Ignore case (`-i`).').build(),
        ignoreWhitespace: new OptionalFlagField(builder, 'Ignore whitespace changes (`-w`).').build(),
        left: builder.string({ minLength: ONE }),
        recursive: new OptionalFlagField(builder, 'Compare directories recursively (`-r`).').build(),
        right: builder.string({ minLength: ONE }),
        unified: builder.optional(builder.integer({
          description: 'Context lines (`-U`). Default: 3.',
          minimum: ZERO,
        })),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the diff input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
