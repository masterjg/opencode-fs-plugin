import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `mktemp` tool. */
export class MktempSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        directory: builder.optional(builder.boolean({
          description: 'Create a directory instead of a file (`-d`).',
        })),
        suffix: builder.optional(builder.string({ description: 'Suffix to append.' })),
        template: builder.optional(builder.string({
          description: 'Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX.',
        })),
        tmpdir: builder.optional(builder.string({
          description: 'Directory for the temporary path (`-p`).',
        })),
      },
      { additionalProperties: false },
    );
  }
}
