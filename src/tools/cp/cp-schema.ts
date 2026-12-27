import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { RecursiveCopyField } from '@/core/schema/fields/recursive-copy-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { SourceAliasField } from '@/core/schema/fields/source-alias-field.js';
import { SourcesField } from '@/core/schema/fields/sources-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `cp` tool. */
export class CpSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        archive: new OptionalFlagField(
          builder,
          'Archive mode (`-a`): recursive, preserve, keep symlinks.',
        ).build(),
        dereference: new OptionalFlagField(
          builder,
          'Follow source symlinks (`-L`); default true.',
        ).build(),
        destination: builder.string({ minLength: ONE }),
        force: new OptionalFlagField(builder, 'Overwrite existing destinations (`-f`).').build(),
        noClobber: new OptionalFlagField(builder, 'Never overwrite existing files (`-n`).').build(),
        preserve: new OptionalFlagField(builder, 'Preserve mode and timestamps (`-p`).').build(),
        recursive: new RecursiveCopyField(builder).build(),
        source: new SourceAliasField(builder).build(),
        sources: new SourcesField(builder).build(),
        update: new OptionalFlagField(
          builder,
          'Copy only when the source is newer (`-u`).',
        ).build(),
        verbose: new OptionalFlagField(builder, 'Report copied paths (`-v`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
