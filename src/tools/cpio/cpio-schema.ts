import { ArchiveModeField } from '@/core/schema/fields/archive-mode.js';
import { MembersField } from '@/core/schema/fields/members-field.js';
import { ONE } from '@/core/support/numbers/one.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { VerboseMembersField } from '@/core/schema/fields/verbose-members-field.js';

/** Schema definition for the `cpio` tool. */
export class CpioSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        archive: builder.string({
          description: 'Archive path (`-F`).',
          minLength: ONE,
        }),
        directory: builder.optional(builder.string({
          description: 'Base directory for member names or extraction.',
        })),
        input: builder.optional(builder.string({
          description: 'Text data to archive when paths are omitted.',
        })),
        member: builder.optional(builder.string({
          description: 'Archive member name for stream input.',
        })),
        members: new MembersField(builder).build(),
        mode: new ArchiveModeField(builder, 'Operation (`-o`, `-t`, `-i`).').build(),
        paths: new OptionalStringArrayField(builder, 'Members to create.').build(),
        verbose: new VerboseMembersField(builder).build(),
      },
      { additionalProperties: false },
    );
  }
}
