import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `rm` tool. */
export class RmSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        dir: builder.optional(builder.boolean({
          description: 'Remove empty directories like `rm -d`.',
        })),
        force: builder.optional(builder.boolean({
          description: 'Ignore missing files and never prompt (`-f`).',
        })),
        paths: builder.array(
          builder.string({ minLength: ONE }),
          {
            description: 'Files, symlinks or directories to remove, like `rm FILE...`.',
            minItems: ONE,
          },
        ),
        recursive: builder.optional(builder.boolean({
          description: 'Remove directories and their contents recursively (`-r`, `-R`).',
        })),
        verbose: builder.optional(builder.boolean({
          description: 'Report each removed path like `rm -v`.',
        })),
      },
      { additionalProperties: false },
    );
  }
}
