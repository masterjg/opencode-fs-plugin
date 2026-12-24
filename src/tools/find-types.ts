import type { Ctx, RunContext } from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import type { fs } from '../core/runtime.js';
import type { Patterns } from './find-match.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export type MatchAction = 'print' | 'delete' | 'trash';
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type Match = { depth: number; full: string }
  & { isRoot: boolean; requested: string }
  & { root: string; stats: FileStats };
export type Scan = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly patterns: Patterns };
export type ReferenceRequest = Readonly<{ ctx: Pick<RunContext, 'permission' | 'sandbox'>; reference: string }>;
export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    action: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('print'),
          schemaLiteral('delete'),
          schemaLiteral('trash'),
        ],
        {
          description: 'What to do with matches. Default `print`. `delete`/`trash` are destructive and '
            + 'assert `fs_rm`/`fs_trash`; the starting directory itself is never '
            + 'removed.',
        },
      ),
    ),
    empty: schemaOptional(schemaBoolean({ description: 'Empty files or directories (`-empty`).' })),
    follow: schemaOptional(schemaBoolean({ description: 'Follow symlinks (`-L`).' })),
    fstype: schemaOptional(
      schemaString({ description: 'Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`).' }),
    ),
    gid: schemaOptional(schemaInteger({ description: 'Numeric group gid (`-gid`).', minimum: ZERO })),
    group: schemaOptional(schemaString({ description: 'Group name or gid (`-group`).' })),
    ilname: schemaOptional(schemaString({ description: 'Case-insensitive symlink target glob (`-ilname`).' })),
    iname: schemaOptional(schemaString({ description: 'Case-insensitive filename glob (`-iname`).' })),
    inum: schemaOptional(schemaInteger({ description: 'Exact inode number (`-inum`).', minimum: ZERO })),
    iregex: schemaOptional(schemaString({ description: 'Case-insensitive full-path regex (`-iregex`).' })),
    links: schemaOptional(schemaString({ description: 'Hard-link count expression, e.g. +1 (`-links`).' })),
    lname: schemaOptional(schemaString({ description: 'Symlink target glob (`-lname`).' })),
    maxDepth: schemaOptional(schemaInteger({ description: 'Maximum depth (`-maxdepth`).', minimum: ZERO })),
    minDepth: schemaOptional(schemaInteger({ description: 'Minimum depth (`-mindepth`).', minimum: ZERO })),
    mmin: schemaOptional(schemaString({ description: 'Modification age in minutes (`-mmin`).' })),
    mtime: schemaOptional(schemaString({ description: 'Modification age in days, e.g. +7 (`-mtime`).' })),
    name: schemaOptional(schemaString({ description: 'Filename glob (`-name`).' })),
    newer: schemaOptional(schemaString({ description: 'Only entries newer than this file (`-newer`).' })),
    newerXY: schemaOptional(
      schemaString({ description: 'GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref.' }),
    ),
    path: schemaOptional(schemaString({ description: 'Alias for a single element of `paths`.' })),
    pathPattern: schemaOptional(schemaString({ description: 'Path glob (`-path`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Starting paths. Default: [\'.\'].' }),
    ),
    perm: schemaOptional(schemaString({ description: 'Octal permission mode (`-perm`).' })),
    print0: schemaOptional(schemaBoolean({ description: 'NUL-separated output (`-print0`).' })),
    printf: schemaOptional(schemaString({ description: 'Per-match format string (`-printf`).' })),
    recursive: schemaOptional(
      schemaBoolean({ description: 'Delete matched directories recursively (`action: delete` only).' }),
    ),
    regex: schemaOptional(schemaString({ description: 'Full-path regular expression (`-regex`).' })),
    samefile: schemaOptional(
      schemaString({ description: 'Same device and inode as this path (`-samefile`).' }),
    ),
    size: schemaOptional(schemaString({ description: 'Size expression, e.g. +10k or -1M (`-size`).' })),
    sort: schemaOptional(schemaBoolean({ description: 'Sort results lexically. Default: true.' })),
    type: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('f'),
          schemaLiteral('d'),
          schemaLiteral('l'),
          schemaLiteral('p'),
          schemaLiteral('s'),
        ],
        { description: 'Entry type (`-type`).' },
      ),
    ),
    uid: schemaOptional(schemaInteger({ description: 'Numeric owner uid (`-uid`).', minimum: ZERO })),
    user: schemaOptional(schemaString({ description: 'Owner name or uid (`-user`).' })),
  },
  { additionalProperties: false },
);

