import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `uptime` tool. */
export class UptimeSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        loadAverage: builder.optional(builder.boolean({
          description: 'Append the 1/5/15-minute load averages.',
        })),
        pretty: builder.optional(builder.boolean({
          description: 'Human-readable duration instead of seconds (`-p`).',
        })),
      },
      { additionalProperties: false },
    );
  }
}
