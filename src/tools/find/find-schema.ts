import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Schema definition for the `find` tool. */
export class FindSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  /** Builds the complete find input schema. */
  public constructor() {
    this.schema = this.builder.object(
      {
        ...this.actionFields(),
        ...this.filterFields(),
        ...this.depthFields(),
        ...this.pathFields(),
        ...this.resultFields(),
        ...this.typeFields(),
      },
      { additionalProperties: false },
    );
  }

  /** Builds the predicate expression fields for actions and filters. */
  private actionFields(): Record<string, TSchema> {
    return {
      action: this.builder.optional(this.builder.union(
        [
          this.builder.literal('print'),
          this.builder.literal('delete'),
          this.builder.literal('trash'),
        ],
        {
          description: 'What to do with matches. Default `print`. `delete`/`trash` are destructive and '
            + 'assert `fs_rm`/`fs_trash`; the starting directory itself is never '
            + 'removed.',
        },
      )),
      empty: this.optionalBoolean('Empty files or directories (`-empty`).'),
      follow: this.optionalBoolean('Follow symlinks (`-L`).'),
      fstype: this.optionalString('Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`).'),
      gid: this.optionalInteger('Numeric group gid (`-gid`).'),
      group: this.optionalString('Group name or gid (`-group`).'),
    };
  }

  /** Builds the name and link predicate fields. */
  private filterFields(): Record<string, TSchema> {
    return {
      ilname: this.optionalString('Case-insensitive symlink target glob (`-ilname`).'),
      iname: this.optionalString('Case-insensitive filename glob (`-iname`).'),
      inum: this.optionalInteger('Exact inode number (`-inum`).'),
      iregex: this.optionalString('Case-insensitive full-path regex (`-iregex`).'),
      links: this.optionalString('Hard-link count expression, e.g. +1 (`-links`).'),
      lname: this.optionalString('Symlink target glob (`-lname`).'),
    };
  }

  /** Builds the depth, age, and filename predicate fields. */
  private depthFields(): Record<string, TSchema> {
    return {
      maxDepth: this.optionalInteger('Maximum depth (`-maxdepth`).'),
      minDepth: this.optionalInteger('Minimum depth (`-mindepth`).'),
      mmin: this.optionalString('Modification age in minutes (`-mmin`).'),
      mtime: this.optionalString('Modification age in days, e.g. +7 (`-mtime`).'),
      name: this.optionalString('Filename glob (`-name`).'),
      newer: this.optionalString('Only entries newer than this file (`-newer`).'),
    };
  }

  /** Builds an optional boolean schema field. */
  private optionalBoolean(description: string): TSchema {
    return this.builder.optional(this.builder.boolean({ description }));
  }

  /** Builds an optional non-negative integer schema field. */
  private optionalInteger(description: string): TSchema {
    return this.builder.optional(this.builder.integer({
      description,
      minimum: ZERO,
    }));
  }

  /** Builds an optional string schema field. */
  private optionalString(description: string): TSchema {
    return this.builder.optional(this.builder.string({ description }));
  }

  /** Builds the reference, path, and permission predicate fields. */
  private pathFields(): Record<string, TSchema> {
    return {
      newerXY: this.optionalString('GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref.'),
      path: this.optionalString('Alias for a single element of `paths`.'),
      pathPattern: this.optionalString('Path glob (`-path`).'),
      paths: this.builder.optional(this.builder.array(
        this.builder.string({ minLength: ONE }),
        { description: 'Starting paths. Default: [\'.\'].' },
      )),
      perm: this.optionalString('Octal permission mode (`-perm`).'),
      print0: this.optionalBoolean('NUL-separated output (`-print0`).'),
    };
  }

  /** Builds the format, recursion, and regex predicate fields. */
  private resultFields(): Record<string, TSchema> {
    return {
      printf: this.optionalString('Per-match format string (`-printf`).'),
      recursive: this.optionalBoolean('Delete matched directories recursively (`action: delete` only).'),
      regex: this.optionalString('Full-path regular expression (`-regex`).'),
      samefile: this.optionalString('Same device and inode as this path (`-samefile`).'),
      size: this.optionalString('Size expression, e.g. +10k or -1M (`-size`).'),
      sort: this.optionalBoolean('Sort results lexically. Default: true.'),
    };
  }

  /** Builds the entry type and owner predicate fields. */
  private typeFields(): Record<string, TSchema> {
    return {
      type: this.builder.optional(this.builder.union(
        [
          this.builder.literal('f'),
          this.builder.literal('d'),
          this.builder.literal('l'),
          this.builder.literal('p'),
          this.builder.literal('s'),
        ],
        { description: 'Entry type (`-type`).' },
      )),
      uid: this.optionalInteger('Numeric owner uid (`-uid`).'),
      user: this.optionalString('Owner name or uid (`-user`).'),
    };
  }
}
