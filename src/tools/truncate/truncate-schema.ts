import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { StringArrayField } from '@/core/schema/fields/string-array-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `truncate` tool. */
export class TruncateSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        noCreate: new OptionalFlagField(builder, 'Do not create missing files (`-c`).').build(),
        noDereference: new OptionalFlagField(builder, 'Do not follow a final symlink (`-o`).').build(),
        paths: new StringArrayField(builder).build(),
        reference: builder.optional(builder.string({ description: 'Use another file\'s size (`-r`).' })),
        size: builder.optional(builder.string({
          description: 'Target size, optionally relative with leading + or -, e.g. 10M.',
        })),
      },
      { additionalProperties: false },
    );
  }
}
