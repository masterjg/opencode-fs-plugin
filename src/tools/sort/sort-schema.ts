import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema for the sort tool. */
export class SortSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        ...SortSchema.baseFields(builder),
        ...SortSchema.optionFields(builder),
      },
      { additionalProperties: false },
    );
  }

  private static baseFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      check: new OptionalFlagField(builder, 'Check whether input is sorted (`-c`).').build(),
      checkQuiet: new OptionalFlagField(builder, 'Check sortedness without output (`-C`).').build(),
      dictionary: new OptionalFlagField(builder, 'Consider only blanks and alphanumerics (`-d`).').build(),
      field: builder.optional(builder.integer({
        description: 'Sort by this 1-based field (`-k`).',
        minimum: ONE,
      })),
      generalNumeric: new OptionalFlagField(
        builder,
        'Compare general numeric values, including exponents (`-g`).',
      ).build(),
      humanNumeric: new OptionalFlagField(
        builder,
        'Compare human-readable sizes such as 1K, 2M (`-h`).',
      ).build(),
      ignoreCase: new OptionalFlagField(builder, 'Fold case (`-f`).').build(),
      ignoreLeadingBlanks: new OptionalFlagField(builder, 'Ignore leading blanks (`-b`).').build(),
    };
  }

  private static optionFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      ignoreNonPrinting: new OptionalFlagField(
        builder,
        'Ignore non-printing characters (`-i`).',
      ).build(),
      keys: builder.optional(builder.array(
        builder.string({ minLength: ONE }),
        { description: 'Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4.' },
      )),
      numeric: new OptionalFlagField(builder, 'Compare numerically (`-n`).').build(),
      paths: new ReadPathsField(builder).build(),
      reverse: new OptionalFlagField(builder, 'Reverse the result (`-r`).').build(),
      separator: builder.optional(builder.string({
        description: 'Field separator (`-t`). Default: whitespace.',
      })),
      stable: new OptionalFlagField(
        builder,
        'Disable the last-resort whole-line comparison (`-s`).',
      ).build(),
      unique: new OptionalFlagField(builder, 'Remove duplicate lines (`-u`).').build(),
      version: new OptionalFlagField(builder, 'Natural version sort (`-V`).').build(),
      zeroTerminated: new OptionalFlagField(builder, 'NUL-separated records (`-z`).').build(),
    };
  }

  /** Returns the sort input schema. */
  public build(): TSchema {
    return this.schema;
  }
}
