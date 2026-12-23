import {
  boolField,
  closedObject,
  pathsField,
  textField,
} from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { fs } from '../core/runtime.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type SortKey = 'name' | 'size' | 'time' | 'none';
export interface Entry {
  readonly full: string;
  readonly link?: string;
  readonly name: string;
  readonly stats: FileStats;
}
export type ListingPath = Readonly<{
  depth: number;
  full: string;
  requested: string;
  stats: FileStats;
}>;
export interface ListingView {
  readonly ctx: RunContext;
  readonly input: Input;
}
export interface ListingDir {
  readonly entries: Entry[];
  readonly requested: string;
}
export type Input = Static<typeof inputSchema>;
const SORT_KEYS = typebox.union(
  [
    typebox.literal('name'),
    typebox.literal('size'),
    typebox.literal('time'),
    typebox.literal('none'),
  ],
  { description: 'Sort key. Default: name.' },
);
const lsFields = {
  all: boolField('Include hidden entries and `.`/`..` (`-a`).'),
  almostAll: boolField('Include hidden entries but not `.`/`..` (`-A`).'),
  classify: boolField('Append file type indicators (`-F`).'),
  directory: boolField('List directories themselves, not their contents (`-d`).'),
  extensionSort: boolField('Sort by extension (`-X`).'),
  fullTime: boolField('Full ISO timestamps (`--full-time`).'),
  groupDirectoriesFirst: boolField('List directories before files (`--group-directories-first`).'),
  hide: pathsField('Hide matching names (`--hide`).'),
  human: boolField('Human-readable sizes (`-h`).'),
  ignore: pathsField('Ignore matching names (`--ignore`).'),
  inode: boolField('Print inode numbers (`-i`).'),
  long: boolField('Long listing (`-l`).'),
  noGroup: boolField('Long format without group (`-g`).'),
  noOwner: boolField('Long format without owner (`-o`).'),
  numericIds: boolField('Use numeric uid/gid and long format (`-n`).'),
  onePerLine: boolField('One entry per line (`-1`).'),
  path: textField('Alias for a single element of `paths`.'),
  paths: pathsField("Paths to list. Default: ['.']."),
  quote: boolField('Quote names with C-style escapes (`-Q`).'),
  recursive: boolField('List subdirectories recursively (`-R`).'),
  reverse: typebox.optional(typebox.boolean({ description: 'Reverse the sort order (`-r`).' })),
  size: boolField('Print allocated block counts (`-s`).'),
  slash: boolField('Append `/` to directories (`-p`).'),
  sortBy: typebox.optional(SORT_KEYS),
  timeStyle: typebox.optional(
    typebox.union(
      [
        typebox.literal('full-iso'),
        typebox.literal('long-iso'),
        typebox.literal('iso'),
        typebox.literal('locale'),
      ],
      { description: 'Timestamp style (`--time-style`).' },
    ),
  ),
  versionSort: boolField('Natural version sort (`-v`).'),
};
export const inputSchema = closedObject({ ...lsFields });

/** Collects listing lines for one requested path. */
export type ListingCollector = (job: DeepReadonly<{ path: ListingPath; view: ListingView }>) => Promise<string[]>;
