import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `mkdir` tool. */
export class MkdirSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        mode: builder.optional(builder.string({
          description: 'Permission mode, like `755` or `u=rwx,go=rx`.',
        })),
        parents: builder.optional(builder.boolean({
          description: 'Create missing parents like `mkdir -p`. Default: false.',
        })),
        path: builder.optional(builder.string({
          description: 'Directory path, relative to the project or absolute.',
          minLength: ONE,
        })),
        paths: builder.optional(builder.array(
          builder.string({ minLength: ONE }),
          {
            description: 'Alias for one or more `path` values; do not combine with `path`.',
            minItems: ONE,
          },
        )),
        verbose: builder.optional(builder.boolean({
          description: 'Report the created directory like `mkdir -v`.',
        })),
      },
      { additionalProperties: false },
    );
  }
}
