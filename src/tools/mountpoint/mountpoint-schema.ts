import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the mountpoint tool. */
export class MountpointSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the mountpoint input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        paths: builder.array(
          builder.string({ minLength: ONE }),
          {
            description: 'Paths to test.',
            minItems: ONE,
          },
        ),
        quiet: new OptionalFlagField(builder, 'Print nothing; use the exit code (`-q`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
