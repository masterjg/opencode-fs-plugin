import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NINE = 9;

/** Schema definition for the `zip` tool. */
export class ZipSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        archive: builder.string({
          description: 'ZIP archive to create.',
          minLength: ONE,
        }),
        input: builder.optional(builder.string({
          description: 'Text data to archive when paths are omitted.',
        })),
        level: builder.optional(builder.integer({
          description: 'Compression level.',
          maximum: NINE,
          minimum: ZERO,
        })),
        member: builder.optional(builder.string({
          description: 'Archive member name for stream input.',
        })),
        paths: builder.optional(builder.array(
          builder.string({ minLength: ONE }),
          { minItems: ONE },
        )),
      },
      { additionalProperties: false },
    );
  }
}
