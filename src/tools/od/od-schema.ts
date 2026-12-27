import { ONE } from '@/core/support/numbers/one.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NUMBER_64 = 64;

/** Schema for the od tool. */
export class OdSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        length: builder.optional(builder.integer({
          description: 'Maximum bytes to dump.',
          minimum: ONE,
        })),
        offset: builder.optional(builder.integer({
          description: 'Start byte offset. Default: 0.',
          minimum: ZERO,
        })),
        paths: new ReadPathsField(builder).build(),
        width: builder.optional(builder.integer({
          description: 'Bytes per line. Default: 16.',
          maximum: NUMBER_64,
          minimum: ONE,
        })),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the od input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
