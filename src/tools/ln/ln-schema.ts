import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { SourceAliasField } from '@/core/schema/fields/source-alias-field.js';
import { SourcesField } from '@/core/schema/fields/sources-field.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `ln` tool. */
export class LnSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        destination: builder.string({
          description: 'Link path, or an existing directory for multiple sources.',
          minLength: ONE,
        }),
        force: builder.optional(builder.boolean({
          description: 'Replace existing destinations (`-f`).',
        })),
        noDereference: builder.optional(builder.boolean({
          description: 'Hard-link a symlink itself (`-P`).',
        })),
        relative: builder.optional(builder.boolean({
          description: 'Create relative symbolic links (`-r`).',
        })),
        source: new SourceAliasField(builder).build(),
        sources: new SourcesField(builder).build(),
        symbolic: builder.optional(builder.boolean({
          description: 'Create symbolic links (`-s`).',
        })),
        verbose: builder.optional(builder.boolean({
          description: 'Report created links (`-v`).',
        })),
      },
      { additionalProperties: false },
    );
  }
}
