import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { PathsAliasField } from '@/core/schema/fields/paths-alias-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the cat tool. */
export class CatSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        number: new OptionalFlagField(builder, 'Number all output lines (`-n`).').build(),
        numberNonBlank: new OptionalFlagField(builder, 'Number only non-blank lines (`-b`).').build(),
        path: new PathsAliasField(builder).build(),
        paths: new OptionalStringArrayField(builder, 'Files to concatenate. Omit to read stdin.').build(),
        showEnds: new OptionalFlagField(builder, 'Show line ends as `$` (`-E`).').build(),
        showNonPrinting: new OptionalFlagField(builder, 'Show non-printing characters (`-v`).').build(),
        showTabs: new OptionalFlagField(builder, 'Show tabs as `^I` (`-T`).').build(),
        squeezeBlank: new OptionalFlagField(builder, 'Collapse repeated blank lines (`-s`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
