import { ArchiveModeField } from '@/core/schema/fields/archive-mode.js';
import { MembersField } from '@/core/schema/fields/members-field.js';
import { ONE } from '@/core/support/numbers/one.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `ar` tool. */
export class ArSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        archive: builder.string({
          description: 'Archive path.',
          minLength: ONE,
        }),
        directory: builder.optional(builder.string({
          description: 'Extraction directory. Default: current.',
        })),
        members: new MembersField(builder).build(),
        mode: new ArchiveModeField(builder, 'Operation.').build(),
        paths: new OptionalStringArrayField(builder, 'Files to archive (create).').build(),
      },
      { additionalProperties: false },
    );
  }
}
