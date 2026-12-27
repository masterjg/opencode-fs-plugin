import { ONE } from '@/core/support/numbers/one.js';
import { QuietHeadersField } from '@/core/schema/fields/quiet-headers-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { VerboseHeadersField } from '@/core/schema/fields/verbose-headers-field.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema definition for the head tool. */
export class HeadSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        bytes: builder.optional(builder.integer({
          description: 'Number of bytes (`-c`).',
          minimum: ONE,
        })),
        lines: builder.optional(builder.integer({
          description: 'Number of lines. Default: 10 (`-n`).',
          minimum: ONE,
        })),
        paths: new ReadPathsField(builder).build(),
        quiet: new QuietHeadersField(builder).build(),
        skip: builder.optional(builder.integer({
          description: 'Skip this many leading lines before output (`sed -n \'a,bp\'` ranges).',
          minimum: ZERO,
        })),
        verbose: new VerboseHeadersField(builder).build(),
      },
      { additionalProperties: false },
    );
  }
}
