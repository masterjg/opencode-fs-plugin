import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the wc tool. */
export class WcSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        bytes: new OptionalFlagField(builder, 'Count bytes (`-c`).').build(),
        chars: new OptionalFlagField(builder, 'Count characters (`-m`).').build(),
        lines: new OptionalFlagField(builder, 'Count lines (`-l`).').build(),
        maxLineLength: new OptionalFlagField(builder, 'Print the longest line length (`-L`).').build(),
        paths: new ReadPathsField(builder).build(),
        words: new OptionalFlagField(builder, 'Count words (`-w`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the wc input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
