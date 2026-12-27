import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { StringArrayField } from '@/core/schema/fields/string-array-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `chmod` tool. */
export class ChmodSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        changes: new OptionalFlagField(builder, 'Report only actual changes (`-c`).').build(),
        mode: new OptionalAliasField(
          builder,
          'Octal or symbolic mode, e.g. 755 or u=rwx,go=rx.',
          false,
        ).build(),
        noDereference: new OptionalFlagField(builder, 'Refuse to follow symlinks (`-h`).').build(),
        paths: new StringArrayField(builder).build(),
        recursive: new OptionalFlagField(builder, 'Change modes recursively (`-R`).').build(),
        reference: new OptionalAliasField(
          builder,
          "Use another file's mode (`--reference`).",
          false,
        ).build(),
        silent: new OptionalFlagField(builder, 'Suppress most errors (`-f`).').build(),
        verbose: new OptionalFlagField(builder, 'Report every changed path (`-v`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
