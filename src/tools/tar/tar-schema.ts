import { ArchiveModeField } from '@/core/schema/fields/archive-mode.js';
import { ONE } from '@/core/support/numbers/one.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { VerboseMembersField } from '@/core/schema/fields/verbose-members-field.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema definition for the `tar` tool. */
export class TarSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        ...TarSchema.archiveFields(builder),
        ...TarSchema.optionFields(builder),
      },
      { additionalProperties: false },
    );
  }

  private static archiveFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      archive: builder.string({
        description: 'Archive path (`-f`).',
        minLength: ONE,
      }),
      directory: builder.optional(builder.string({
        description: 'Working directory (`-C`).',
      })),
      exclude: new OptionalStringArrayField(builder, 'Exclude globs.').build(),
      gzip: builder.optional(builder.boolean({
        description: 'Use gzip compression (`-z`). Inferred from .gz/.tgz.',
      })),
      input: builder.optional(builder.string({
        description: 'Text data to archive when paths are omitted.',
      })),
    };
  }

  private static optionFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      member: builder.optional(builder.string({
        description: 'Archive member name for stream input.',
      })),
      mode: new ArchiveModeField(builder, 'Tar operation (`-c`, `-x`, `-t`).').build(),
      paths: new OptionalStringArrayField(
        builder,
        'Members to create, or paths to list/extract.',
      ).build(),
      stripComponents: builder.optional(builder.integer({
        description: 'Strip leading path components (`--strip-components`).',
        minimum: ZERO,
      })),
      verbose: new VerboseMembersField(builder).build(),
    };
  }
}
