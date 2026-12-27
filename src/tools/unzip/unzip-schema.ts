import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `unzip` tool. */
export class UnzipSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        archive: builder.string({
          description: 'ZIP archive to read.',
          minLength: ONE,
        }),
        directory: builder.optional(builder.string({
          description: 'Destination directory (`-d`).',
        })),
        mode: builder.optional(builder.union(
          [
            builder.literal('extract'),
            builder.literal('list'),
          ],
          { description: 'Operation. Default: extract.' },
        )),
        noOverwrite: new OptionalFlagField(builder, 'Never overwrite (`-n`).').build(),
        overwrite: new OptionalFlagField(builder, 'Overwrite existing files (`-o`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
