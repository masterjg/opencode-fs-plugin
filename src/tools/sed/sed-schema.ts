import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { PathsAliasField } from '@/core/schema/fields/paths-alias-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the sed tool. */
export class SedSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        expression: builder.optional(builder.string({
          description: 'Alias for a single element of `expressions`.',
          minLength: ONE,
        })),
        expressions: new OptionalStringArrayField(builder, 'Additional -e expressions.').build(),
        extendedRegexp: new OptionalFlagField(builder, 'Use extended regular expressions (`-E`).').build(),
        inPlace: new OptionalFlagField(builder, 'Edit files in place (`-i`).').build(),
        path: new PathsAliasField(builder).build(),
        paths: new OptionalStringArrayField(builder, 'Files to process. Omit to read stdin.').build(),
        quiet: new OptionalFlagField(builder, 'Suppress automatic output (`-n`).').build(),
        script: builder.optional(builder.string({
          description: 'sed substitution, e.g. s/old/new/g.',
        })),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the sed input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
