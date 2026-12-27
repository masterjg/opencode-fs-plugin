import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `date` tool. */
export class DateSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  public constructor() {
    const builder: Ro<SchemaBuilder> = this.builder;
    this.schema = builder.object(
      {
        format: builder.optional(builder.union(
          [
            builder.literal('iso'),
            builder.literal('unix'),
            builder.literal('rfc'),
            builder.literal('date'),
          ],
          { description: 'Output style. Default: iso.' },
        )),
        utc: new OptionalFlagField(builder, 'Use UTC (`-u`).').build(),
        value: builder.optional(builder.string({
          description: 'Date string parsed by Date.parse, or @epoch seconds (`-d`).',
        })),
      },
      { additionalProperties: false },
    );
  }
}
