import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema for the du tool. */
export class DuSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the du input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        all: new OptionalFlagField(builder, 'Print every file, not just directories (`-a`).').build(),
        follow: new OptionalFlagField(builder, 'Follow symlinks (`-L`).').build(),
        human: new OptionalFlagField(builder, 'Human-readable sizes (`-h`).').build(),
        maxDepth: builder.optional(builder.integer({
          description: 'Maximum recursion depth (`-d`).',
          minimum: ZERO,
        })),
        oneFileSystem: new OptionalFlagField(builder, 'Stay on the starting filesystem (`-x`).').build(),
        paths: new OptionalStringArrayField(builder, "Paths to measure. Default: ['.'].").build(),
        summarize: new OptionalFlagField(builder, 'Only print a total per argument (`-s`).').build(),
        total: new OptionalFlagField(builder, 'Print a grand total (`-c`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
