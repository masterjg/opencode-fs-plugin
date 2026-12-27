import { KeepInputField } from '@/core/schema/fields/keep-input-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { OverwriteOutputField } from '@/core/schema/fields/overwrite-output-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NINE = 9;

/** Schema definition for the `gzip` tool. */
export class GzipSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        force: new OverwriteOutputField(builder).build(),
        keep: new KeepInputField(builder).build(),
        level: builder.optional(builder.integer({
          description: 'Compression level (`-1`..`-9`).',
          maximum: NINE,
          minimum: ZERO,
        })),
        paths: new OptionalStringArrayField(
          builder,
          'Files to compress. Omit to read stdin.',
        ).build(),
        stdout: new OptionalFlagField(builder, 'Write compressed data to stdout (`-c`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
