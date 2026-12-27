import { ONE } from '@/core/support/numbers/one.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { PathsAliasPlainField } from '@/core/schema/fields/paths-alias-plain-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema provider for grep input. */
export class GrepSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  /** Builds the grep input schema covering every matching and output flag. */
  public constructor() {
    this.schema = this.builder.object(
      {
        ...this.inputProperties(),
        ...this.matchingProperties(),
        ...this.outputProperties(),
      },
      { additionalProperties: false },
    );
  }

  /** Returns the grep input schema. */
  public build(): TSchema {
    return this.schema;
  }

  /** Builds schema properties for input limits and summary output. */
  private inputProperties(): Record<string, TSchema> {
    return {
      after: this.optionalInteger('Lines after (`-A`).', this.zero),
      before: this.optionalInteger('Lines before (`-B`).', this.zero),
      context: this.optionalInteger('Lines of context (`-C`).', this.zero),
      count: new OptionalFlagField(this.builder, 'Print match counts (`-c`).').build(),
      exclude: new OptionalStringArrayField(this.builder, 'Skip matching globs (`--exclude`).').build(),
      extended: new OptionalFlagField(this.builder, 'Extended regular expressions (`-E`).').build(),
      filesWithMatches: new OptionalFlagField(this.builder, 'Only print matching filenames (`-l`).').build(),
      filesWithoutMatch: new OptionalFlagField(this.builder, 'Only print non-matching filenames (`-L`).').build(),
    };
  }

  /** Builds schema properties controlling pattern matching semantics. */
  private matchingProperties(): Record<string, TSchema> {
    return {
      fixed: new OptionalFlagField(this.builder, 'Treat the pattern as literal text (`-F`).').build(),
      ignoreCase: new OptionalFlagField(this.builder, 'Case-insensitive search (`-i`).').build(),
      include: new OptionalStringArrayField(this.builder, 'Only search matching globs (`--include`).').build(),
      invert: new OptionalFlagField(this.builder, 'Select non-matching lines (`-v`).').build(),
      limit: this.optionalInteger('Alias for `maxCount`.', this.one),
      line: new OptionalFlagField(this.builder, 'Match whole lines (`-x`).').build(),
      lineNumbers: new OptionalFlagField(this.builder, 'Print line numbers (`-n`).').build(),
      maxCount: this.optionalInteger('Maximum matches per file (`-m`).', this.one),
    };
  }

  /** Builds an optional integer property with a minimum bound. */
  private optionalInteger(description: string, minimum: number): TSchema {
    return this.builder.optional(this.builder.integer({
      description,
      minimum,
    }));
  }

  /** Builds schema properties for output formatting and path inputs. */
  private outputProperties(): Record<string, TSchema> {
    return {
      noFilename: new OptionalFlagField(this.builder, 'Never print filenames (`-h`).').build(),
      noMessages: new OptionalFlagField(this.builder, 'Suppress error messages (`-s`).').build(),
      onlyMatching: new OptionalFlagField(this.builder, 'Print only the matching parts (`-o`).').build(),
      path: new PathsAliasPlainField(this.builder).build(),
      paths: new OptionalStringArrayField(this.builder, 'Files or directories. Omit to read stdin.').build(),
      pattern: this.builder.string({ description: 'Search pattern.' }),
      recursive: new OptionalFlagField(this.builder, 'Search directories recursively (`-r`).').build(),
      withFilename: new OptionalFlagField(this.builder, 'Prefix matches with filenames (`-H`).').build(),
      word: new OptionalFlagField(this.builder, 'Match whole words (`-w`).').build(),
    };
  }
}
