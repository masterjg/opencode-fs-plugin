import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array.js';
import { PathsAliasPlainField } from '@/core/schema/fields/paths-alias-plain-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema definition for the ls tool. */
export class LsSchema implements SchemaProvider {
  public readonly schema: TSchema;

  /** Builds the ls input schema. */
  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = builder.object(
      {
        ...LsSchema.firstFields(builder),
        ...LsSchema.secondFields(builder),
        ...LsSchema.thirdFields(builder),
      },
      { additionalProperties: false },
    );
  }

  /** Builds the first alphabetical block of ls option fields. */
  private static firstFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      all: new OptionalFlagField(builder, 'Include hidden entries and `.`/`..` (`-a`).').build(),
      almostAll: new OptionalFlagField(
        builder,
        'Include hidden entries but not `.`/`..` (`-A`).',
      ).build(),
      classify: new OptionalFlagField(builder, 'Append file type indicators (`-F`).').build(),
      directory: new OptionalFlagField(
        builder,
        'List directories themselves, not their contents (`-d`).',
      ).build(),
      extensionSort: new OptionalFlagField(builder, 'Sort by extension (`-X`).').build(),
      fullTime: new OptionalFlagField(builder, 'Full ISO timestamps (`--full-time`).').build(),
    };
  }

  /** Builds the middle alphabetical block of ls option fields. */
  private static secondFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      groupDirectoriesFirst: new OptionalFlagField(
        builder,
        'List directories before files (`--group-directories-first`).',
      ).build(),
      hide: new OptionalStringArrayField(builder, 'Hide matching names (`--hide`).').build(),
      human: new OptionalFlagField(builder, 'Human-readable sizes (`-h`).').build(),
      ignore: new OptionalStringArrayField(builder, 'Ignore matching names (`--ignore`).').build(),
      inode: new OptionalFlagField(builder, 'Print inode numbers (`-i`).').build(),
      long: new OptionalFlagField(builder, 'Long listing (`-l`).').build(),
      noGroup: new OptionalFlagField(builder, 'Long format without group (`-g`).').build(),
      noOwner: new OptionalFlagField(builder, 'Long format without owner (`-o`).').build(),
      numericIds: new OptionalFlagField(
        builder,
        'Use numeric uid/gid and long format (`-n`).',
      ).build(),
      onePerLine: new OptionalFlagField(builder, 'One entry per line (`-1`).').build(),
      path: new PathsAliasPlainField(builder).build(),
      paths: new OptionalStringArrayField(builder, "Paths to list. Default: ['.'].").build(),
    };
  }

  /** Builds the final alphabetical block of ls option fields. */
  private static thirdFields(builder: Ro<SchemaBuilder>): Record<string, TSchema> {
    return {
      quote: new OptionalFlagField(builder, 'Quote names with C-style escapes (`-Q`).').build(),
      recursive: new OptionalFlagField(builder, 'List subdirectories recursively (`-R`).').build(),
      reverse: new OptionalFlagField(builder, 'Reverse the sort order (`-r`).').build(),
      size: new OptionalFlagField(builder, 'Print allocated block counts (`-s`).').build(),
      slash: new OptionalFlagField(builder, 'Append `/` to directories (`-p`).').build(),
      sortBy: builder.optional(builder.union(
        [
          builder.literal('name'),
          builder.literal('size'),
          builder.literal('time'),
          builder.literal('none'),
        ],
        { description: 'Sort key. Default: name.' },
      )),
      timeStyle: builder.optional(builder.union(
        [
          builder.literal('full-iso'),
          builder.literal('long-iso'),
          builder.literal('iso'),
          builder.literal('locale'),
        ],
        { description: 'Timestamp style (`--time-style`).' },
      )),
      versionSort: new OptionalFlagField(builder, 'Natural version sort (`-v`).').build(),
    };
  }
}
