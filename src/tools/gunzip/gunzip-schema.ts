import { KeepInputField } from '@/core/schema/fields/keep-input-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { OverwriteOutputField } from '@/core/schema/fields/overwrite-output-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `gunzip` tool. */
export class GunzipSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        force: new OverwriteOutputField(builder).build(),
        keep: new KeepInputField(builder).build(),
        paths: new OptionalStringArrayField(
          builder,
          'Files to decompress. Omit to read stdin.',
        ).build(),
        stdout: new OptionalFlagField(builder, 'Write decompressed data to stdout (`-c`).').build(),
        suffix: builder.optional(builder.string({
          description: 'Input suffix. Default: .gz.',
        })),
      },
      { additionalProperties: false },
    );
  }
}
