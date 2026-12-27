import { RequiredPathsField } from '@/core/schema/fields/required-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `readlink` tool. */
export class ReadlinkSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        mode: builder.optional(builder.union(
          [
            builder.literal('raw'),
            builder.literal('canonical'),
            builder.literal('existing'),
            builder.literal('missing'),
          ],
          { description: 'raw, canonical (-f), existing (-e), or missing (-m). Default: raw.' },
        )),
        noNewline: builder.optional(builder.boolean({
          description: 'Do not append a newline (`-n`).',
        })),
        paths: new RequiredPathsField(builder).build(),
      },
      { additionalProperties: false },
    );
  }
}
