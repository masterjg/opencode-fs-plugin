import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const PAGE_SIZE = 4096;

/** Schema definition for the base64 tool. */
export class Base64Schema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        decode: new OptionalFlagField(
          builder,
          'Decode base64 instead of encoding (`-d`).',
        ).build(),
        ignoreGarbage: new OptionalFlagField(
          builder,
          'Drop non-base64 characters while decoding (`-i`).',
        ).build(),
        paths: new OptionalStringArrayField(
          builder,
          'Files to read. Omit to read stdin.',
        ).build(),
        wrap: builder.optional(builder.integer({
          description: 'Encoded line width; 0 disables wrapping. Default: 76.',
          maximum: PAGE_SIZE,
          minimum: ZERO,
        })),
      },
      { additionalProperties: false },
    );
  }
}
