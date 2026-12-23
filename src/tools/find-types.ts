import {
  boolField,
  closedObject,
  intField,
  pathsField,
  textField,
} from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { fs } from '../core/runtime.js';
import type { Patterns } from './find-match.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
import { ZERO } from '../core/numbers.js';

export type MatchAction = 'print' | 'delete' | 'trash';
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export interface Match {
  depth: number;
  full: string;
  isRoot: boolean;
  requested: string;
  root: string;
  stats: FileStats;
}
export interface Scan {
  readonly ctx: DeepReadonly<RunContext>;
  readonly input: DeepReadonly<Input>;
  readonly patterns: Patterns;
}

/** A reference-file lookup on a context that can resolve and gate paths. */
export type ReferenceRequest = Readonly<{ ctx: Pick<RunContext, 'permission' | 'sandbox'>; reference: string }>;
const ACTION_VALUES = typebox.union([
  typebox.literal('print'),
  typebox.literal('delete'),
  typebox.literal('trash'),
], {
  description: [
    'What to do with matches. Default `print`. `delete`/`trash` are destructive and assert',
    '`fs_rm`/`fs_trash`; the starting directory itself is never removed.',
  ].join(' '),
});
export const inputSchema = closedObject({
  action: typebox.optional(ACTION_VALUES),
  empty: boolField('Empty files or directories (`-empty`).'),
  follow: boolField('Follow symlinks (`-L`).'),
  fstype: textField('Filesystem type, e.g. ext4, tmpfs, nfs (`-fstype`).'),
  gid: typebox.optional(typebox.integer({ description: 'Numeric group gid (`-gid`).', minimum: ZERO })),
  group: typebox.optional(typebox.string({ description: 'Group name or gid (`-group`).' })),
  ilname: typebox.optional(typebox.string({ description: 'Case-insensitive symlink target glob (`-ilname`).' })),
  iname: textField('Case-insensitive filename glob (`-iname`).'),
  inum: intField('Exact inode number (`-inum`).', ZERO),
  iregex: typebox.optional(typebox.string({ description: 'Case-insensitive full-path regex (`-iregex`).' })),
  links: textField('Hard-link count expression, e.g. +1 (`-links`).'),
  lname: textField('Symlink target glob (`-lname`).'),
  maxDepth: intField('Maximum depth (`-maxdepth`).', ZERO),
  minDepth: typebox.optional(typebox.integer({ description: 'Minimum depth (`-mindepth`).', minimum: ZERO })),
  mmin: typebox.optional(typebox.string({ description: 'Modification age in minutes (`-mmin`).' })),
  mtime: textField('Modification age in days, e.g. +7 (`-mtime`).'),
  name: typebox.optional(typebox.string({ description: 'Filename glob (`-name`).' })),
  newer: typebox.optional(typebox.string({ description: 'Only entries newer than this file (`-newer`).' })),
  newerXY: textField('GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref.'),
  path: textField('Alias for a single element of `paths`.'),
  pathPattern: typebox.optional(typebox.string({ description: 'Path glob (`-path`).' })),
  paths: pathsField("Starting paths. Default: ['.']."),
  perm: typebox.optional(typebox.string({ description: 'Octal permission mode (`-perm`).' })),
  print0: typebox.optional(typebox.boolean({ description: 'NUL-separated output (`-print0`).' })),
  printf: typebox.optional(typebox.string({ description: 'Per-match format string (`-printf`).' })),
  recursive: boolField('Delete matched directories recursively (`action: delete` only).'),
  regex: textField('Full-path regular expression (`-regex`).'),
  samefile: typebox.optional(typebox.string({ description: 'Same device and inode as this path (`-samefile`).' })),
  size: typebox.optional(typebox.string({ description: 'Size expression, e.g. +10k or -1M (`-size`).' })),
  sort: boolField('Sort results lexically. Default: true.'),
  type: typebox.optional(
    typebox.union(
      [
        typebox.literal('f'),
        typebox.literal('d'),
        typebox.literal('l'),
        typebox.literal('p'),
        typebox.literal('s'),
      ],
      { description: 'Entry type (`-type`).' },
    ),
  ),
  uid: intField('Numeric owner uid (`-uid`).', ZERO),
  user: textField('Owner name or uid (`-user`).'),
});
export type Input = Static<typeof inputSchema>;
