import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the `id` tool. */
export class IdSchema implements SchemaProvider {
  public readonly schema: TSchema = new TypeBoxSchemaBuilder().object(
    {
      only: new TypeBoxSchemaBuilder().optional(IdSchema.onlySchema()),
    },
    { additionalProperties: false },
  );

  private static onlySchema(): TSchema {
    const builder: TypeBoxSchemaBuilder = new TypeBoxSchemaBuilder();
    return builder.union(
      [
        builder.literal('user'),
        builder.literal('group'),
        builder.literal('groups'),
      ],
      { description: 'Print only uid, gid, or group list (`-u`, `-g`, `-G`).' },
    );
  }
}
