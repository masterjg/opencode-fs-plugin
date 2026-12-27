import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema provider for hash input. */
export class HashSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  /** Builds the hash input schema with every supported option. */
  public constructor() {
    this.schema = this.builder.object(
      {
        algorithm: this.builder.optional(this.builder.union(
          [
            this.builder.literal('md5'),
            this.builder.literal('sha1'),
            this.builder.literal('sha256'),
            this.builder.literal('sha512'),
          ],
          { description: 'Hash algorithm. Default: sha256.' },
        )),
        files: new OptionalStringArrayField(
          this.builder,
          'Files to hash. Omit to hash stdin.',
        ).build(),
        path: new OptionalAliasField(
          this.builder,
          'Alias for a single element of `files`.',
        ).build(),
        paths: new OptionalStringArrayField(this.builder, 'Alias for `files`.').build(),
        tag: new OptionalFlagField(this.builder, 'Use BSD-style tagged output (`--tag`).').build(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the hash input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
