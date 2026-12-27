import { ONE } from '@/core/support/numbers/one.js';
import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema definition for the `chown` tool. */
export class ChownSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        gid: builder.optional(builder.integer({ description: 'New numeric group gid.', minimum: ZERO })),
        group: new OptionalAliasField(
          builder,
          'New group name or gid.',
          false,
        ).build(),
        noDereference: new OptionalFlagField(builder, 'Affect symlinks themselves (`-h`).').build(),
        paths: builder.array(
          builder.string({ minLength: ONE }),
          { description: 'Paths to change.', minItems: ONE },
        ),
        recursive: new OptionalFlagField(builder, 'Descend into directories (`-R`).').build(),
        uid: builder.optional(builder.integer({ description: 'New numeric owner uid.', minimum: ZERO })),
        user: new OptionalAliasField(
          builder,
          'New owner name or uid.',
          false,
        ).build(),
      },
      { additionalProperties: false },
    );
  }
}
