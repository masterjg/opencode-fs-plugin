import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const MAX_WIDTH = 20;

/** Schema definition for the nl tool. */
export class NlSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        all: new OptionalFlagField(builder, 'Number blank lines too (`-ba`).').build(),
        paths: new OptionalStringArrayField(
          builder,
          'Files to read. Omit to read stdin.',
        ).build(),
        separator: builder.optional(builder.string({
          description: 'Number separator (`-s`). Default: tab.',
        })),
        start: builder.optional(builder.integer({
          description: 'First line number (`-v`). Default: 1.',
          minimum: ONE,
        })),
        width: builder.optional(builder.integer({
          description: 'Number width (`-w`). Default: 6.',
          maximum: MAX_WIDTH,
          minimum: ONE,
        })),
      },
      { additionalProperties: false },
    );
  }
}
