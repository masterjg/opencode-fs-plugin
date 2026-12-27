import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { QuietHeadersField } from '@/core/schema/fields/quiet-headers-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { VerboseHeadersField } from '@/core/schema/fields/verbose-headers-field.js';

const MAX_INTERVAL_MS = 10000;
const MAX_TIMEOUT_MS = 600000;
const MIN_INTERVAL_MS = 50;
const MIN_TIMEOUT_MS = 100;

/** Schema definition for the tail tool. */
export class TailSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        bytes: TailSchema.positive(builder, 'Number of bytes from the end (`-c`).'),
        follow: TailSchema.flag(builder, 'Follow appended data for a bounded interval (`-f`).'),
        fromStart: TailSchema.flag(builder, 'Treat lines as a 1-based starting line (`-n +N`).'),
        intervalMs: TailSchema.interval(builder, 'Follow poll interval. Default: 250.'),
        lines: TailSchema.positive(builder, 'Number of lines. Default: 10 (`-n`).'),
        maxBytes: TailSchema.positive(
          builder,
          'Maximum appended bytes to return. Default: 1048576.',
        ),
        paths: new ReadPathsField(builder).build(),
        quiet: new QuietHeadersField(builder).build(),
        timeoutMs: TailSchema.timeout(builder, 'Follow duration. Default: 10000.'),
        verbose: new VerboseHeadersField(builder).build(),
      },
      { additionalProperties: false },
    );
  }

  private static flag(builder: Ro<SchemaBuilder>, description: string): TSchema {
    return new OptionalFlagField(builder, description).build();
  }

  private static interval(builder: Ro<SchemaBuilder>, description: string): TSchema {
    return builder.optional(builder.integer({
      description,
      maximum: MAX_INTERVAL_MS,
      minimum: MIN_INTERVAL_MS,
    }));
  }

  private static positive(builder: Ro<SchemaBuilder>, description: string): TSchema {
    return builder.optional(builder.integer({
      description,
      minimum: ONE,
    }));
  }

  private static timeout(builder: Ro<SchemaBuilder>, description: string): TSchema {
    return builder.optional(builder.integer({
      description,
      maximum: MAX_TIMEOUT_MS,
      minimum: MIN_TIMEOUT_MS,
    }));
  }
}
