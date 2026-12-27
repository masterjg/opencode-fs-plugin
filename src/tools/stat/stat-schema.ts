import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalNonemptyPathsField } from '@/core/schema/fields/optional-nonempty-paths-field.js';
import { PathsAliasPlainField } from '@/core/schema/fields/paths-alias-plain-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the stat tool. */
export class StatSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the stat input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        filesystem: new OptionalFlagField(builder, 'Show filesystem status (`-f`).').build(),
        follow: new OptionalFlagField(builder, 'Follow symlinks (`-L`).').build(),
        format: builder.optional(builder.string({
          description: 'printf-style format string (`-c`, `--printf`).',
        })),
        path: new PathsAliasPlainField(builder).build(),
        paths: new OptionalNonemptyPathsField(builder).build(),
        terse: new OptionalFlagField(builder, 'Terse single-line output (`-t`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
