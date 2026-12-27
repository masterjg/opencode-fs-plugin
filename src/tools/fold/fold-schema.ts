import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const MAX_WIDTH = 10000;

/** Schema definition for the fold tool. */
export class FoldSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        paths: new OptionalStringArrayField(builder, 'Files to wrap. Omit to read stdin.').build(),
        spaces: new OptionalFlagField(builder, 'Break at spaces when possible (`-s`).').build(),
        width: builder.optional(builder.integer({
          description: 'Maximum line width. Default: 80 (`-w`).',
          maximum: MAX_WIDTH,
          minimum: ONE,
        })),
      },
      { additionalProperties: false },
    );
  }
}
