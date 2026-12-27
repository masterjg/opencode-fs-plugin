import { ONE } from '@/core/support/numbers/one.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const MAX_MIN_LENGTH = 255;

/** Schema for the strings tool. */
export class StringsSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        minLength: builder.optional(builder.integer({
          description: 'Minimum printable run length. Default: 4.',
          maximum: MAX_MIN_LENGTH,
          minimum: ONE,
        })),
        paths: new ReadPathsField(builder).build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the strings input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
