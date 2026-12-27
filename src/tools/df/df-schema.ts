import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the df tool. */
export class DfSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the df input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        all: new OptionalFlagField(builder, 'Include pseudo filesystems (`-a`).').build(),
        human: new OptionalFlagField(builder, 'Human-readable sizes (`-h`).').build(),
        inodes: new OptionalFlagField(builder, 'Report inode usage (`-i`).').build(),
        paths: new OptionalStringArrayField(builder, "Filesystems to report. Default: ['.'].").build(),
        printType: new OptionalFlagField(builder, 'Print the filesystem type (`-T`).').build(),
      },
      { additionalProperties: false },
    );
  }
}
