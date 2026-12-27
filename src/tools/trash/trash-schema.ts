import { RequiredPathsField } from '@/core/schema/fields/required-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `trash` tool. */
export class TrashSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        force: builder.optional(builder.boolean({
          description: 'Trash even when a target looks unusual.',
        })),
        paths: new RequiredPathsField(builder).build(),
      },
      { additionalProperties: false },
    );
  }
}
