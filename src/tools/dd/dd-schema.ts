import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const SIXTEEN_MEGABYTES = 16_777_216;

/** Schema for the dd tool. */
export class DdSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        ...DdSchema.baseFields(builder),
        ...DdSchema.countFields(builder),
      },
      { additionalProperties: false },
    );
  }

  private static baseFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      blockSize: builder.optional(builder.integer({
        description: 'Block size in bytes (`bs=`). Default: 512.',
        maximum: SIXTEEN_MEGABYTES,
        minimum: ONE,
      })),
      count: builder.optional(builder.integer({
        description: 'Copy at most this many blocks (`count=`).',
        minimum: ONE,
      })),
      input: builder.optional(builder.string({
        description: 'Input file. Omit to read stdin (`if=`).',
      })),
      output: builder.optional(builder.string({
        description: 'Output file. Omit to write stdout (`of=`).',
      })),
    };
  }

  private static countFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      seek: builder.optional(builder.integer({
        description: 'Seek this many output blocks (`seek=`).',
        minimum: ZERO,
      })),
      skip: builder.optional(builder.integer({
        description: 'Skip this many input blocks (`skip=`).',
        minimum: ZERO,
      })),
      status: new OptionalFlagField(builder, 'Print a transfer summary (`status=progress`).').build(),
    };
  }

  /** Returns the dd input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
