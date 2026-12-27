import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `rmdir` tool. */
export class RmdirSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        ignoreNonEmpty: builder.optional(builder.boolean({
          description: 'Ignore non-empty directories like `--ignore-fail-on-non-empty`.',
        })),
        parents: builder.optional(builder.boolean({
          description: 'Remove now-empty parent directories like `rmdir -p`.',
        })),
        paths: builder.array(
          builder.string({ minLength: ONE }),
          {
            description: 'Empty directories to remove, like `rmdir DIR...`.',
            minItems: ONE,
          },
        ),
        verbose: builder.optional(builder.boolean({
          description: 'Report each removed directory like `rmdir -v`.',
        })),
      },
      { additionalProperties: false },
    );
  }
}
