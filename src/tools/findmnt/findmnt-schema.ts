import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the findmnt tool. */
export class FindmntSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the findmnt input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        fsType: new OptionalAliasField(builder, 'Only this filesystem type.', false).build(),
        noHeader: new OptionalFlagField(builder, 'Omit the header row.').build(),
        paths: new OptionalStringArrayField(builder, 'Only mounts containing these paths.').build(),
      },
      { additionalProperties: false },
    );
  }
}
