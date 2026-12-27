import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { SourceAliasField } from '@/core/schema/fields/source-alias-field.js';
import { SourcesField } from '@/core/schema/fields/sources-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `mv` tool. */
export class MvSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        destination: builder.string({ minLength: ONE }),
        force: builder.optional(builder.boolean({
          description: 'Overwrite existing destinations (`-f`).',
        })),
        noClobber: builder.optional(builder.boolean({
          description: 'Never overwrite (`-n`).',
        })),
        source: new SourceAliasField(builder).build(),
        sources: new SourcesField(builder).build(),
        update: builder.optional(builder.boolean({
          description: 'Move only when the source is newer (`-u`).',
        })),
        verbose: builder.optional(builder.boolean({
          description: 'Report moved paths (`-v`).',
        })),
      },
      { additionalProperties: false },
    );
  }
}
