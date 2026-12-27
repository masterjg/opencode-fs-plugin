import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { StringArrayField } from '@/core/schema/fields/string-array-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `touch` tool. */
export class TouchSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        accessOnly: new OptionalFlagField(builder, 'Change only access time (`-a`).').build(),
        date: new OptionalAliasField(
          builder,
          'Date string accepted by Date.parse, or @epoch (`-d`).',
          false,
        ).build(),
        modifyOnly: new OptionalFlagField(builder, 'Change only modification time (`-m`).').build(),
        noCreate: new OptionalFlagField(builder, 'Do not create missing files (`-c`).').build(),
        noDereference: new OptionalFlagField(builder, 'Affect a symlink itself (`-h`).').build(),
        paths: new StringArrayField(builder).build(),
        reference: new OptionalAliasField(
          builder,
          "Use another file's times (`-r`).",
          false,
        ).build(),
        timestamp: new OptionalAliasField(
          builder,
          'GNU -t timestamp [[CC]YY]MMDDhhmm[.ss].',
          false,
        ).build(),
      },
      { additionalProperties: false },
    );
  }
}
