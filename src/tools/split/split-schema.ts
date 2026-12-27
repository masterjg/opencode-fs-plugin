import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the split tool. */
export class SplitSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(SplitSchema.fields(builder), { additionalProperties: false });
  }

  private static fields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      additionalSuffix: builder.optional(builder.string({
        description: 'Extra suffix appended to every name (`--additional-suffix`).',
      })),
      bytes: builder.optional(builder.integer({
        description: 'Bytes per chunk (`-b`).',
        minimum: ONE,
      })),
      input: builder.optional(builder.string({
        description: 'File to split. Omit to read stdin.',
      })),
      lines: builder.optional(builder.integer({
        description: 'Lines per chunk (`-l`).',
        minimum: ONE,
      })),
      numeric: new OptionalFlagField(builder, 'Numeric suffixes (`-d`).').build(),
      prefix: builder.optional(builder.string({
        description: 'Output name prefix. Default: x.',
      })),
      suffixLength: builder.optional(builder.integer({
        description: 'Suffix length (`-a`). Default: 2.',
        maximum: SIXTEEN,
        minimum: ONE,
      })),
    };
  }

  /** Returns the split input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
