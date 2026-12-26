import { optionalStringArray, PATHS_ALIAS_PLAIN_FIELD } from '../core/schema-fields.js';
import {
  schemaArray,
  schemaBoolean,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import type { fs } from '../core/runtime.js';
import { ONE } from '../core/numbers.js';
import type { Ro } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';

export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type SortKey = 'name' | 'size' | 'time' | 'none';
export type Entry = { readonly full: string; readonly link?: string }
  & { readonly name: string; readonly stats: FileStats };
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
export const inputSchema = schemaObject(
  {
    all: schemaOptional(schemaBoolean({ description: 'Include hidden entries and `.`/`..` (`-a`).' })),
    almostAll: schemaOptional(
      schemaBoolean({ description: 'Include hidden entries but not `.`/`..` (`-A`).' }),
    ),
    classify: schemaOptional(schemaBoolean({ description: 'Append file type indicators (`-F`).' })),
    directory: schemaOptional(
      schemaBoolean({ description: 'List directories themselves, not their contents (`-d`).' }),
    ),
    extensionSort: schemaOptional(schemaBoolean({ description: 'Sort by extension (`-X`).' })),
    fullTime: schemaOptional(schemaBoolean({ description: 'Full ISO timestamps (`--full-time`).' })),
    groupDirectoriesFirst: schemaOptional(
      schemaBoolean({ description: 'List directories before files (`--group-directories-first`).' }),
    ),
    hide: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Hide matching names (`--hide`).' }),
    ),
    human: schemaOptional(schemaBoolean({ description: 'Human-readable sizes (`-h`).' })),
    ignore: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Ignore matching names (`--ignore`).' }),
    ),
    inode: schemaOptional(schemaBoolean({ description: 'Print inode numbers (`-i`).' })),
    long: schemaOptional(schemaBoolean({ description: 'Long listing (`-l`).' })),
    noGroup: schemaOptional(schemaBoolean({ description: 'Long format without group (`-g`).' })),
    noOwner: schemaOptional(schemaBoolean({ description: 'Long format without owner (`-o`).' })),
    numericIds: schemaOptional(schemaBoolean({ description: 'Use numeric uid/gid and long format (`-n`).' })),
    onePerLine: schemaOptional(schemaBoolean({ description: 'One entry per line (`-1`).' })),
    path: PATHS_ALIAS_PLAIN_FIELD,
    paths: optionalStringArray('Paths to list. Default: [\'.\'].'),
    quote: schemaOptional(schemaBoolean({ description: 'Quote names with C-style escapes (`-Q`).' })),
    recursive: schemaOptional(schemaBoolean({ description: 'List subdirectories recursively (`-R`).' })),
    reverse: schemaOptional(schemaBoolean({ description: 'Reverse the sort order (`-r`).' })),
    size: schemaOptional(schemaBoolean({ description: 'Print allocated block counts (`-s`).' })),
    slash: schemaOptional(schemaBoolean({ description: 'Append `/` to directories (`-p`).' })),
    sortBy: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('name'),
          schemaLiteral('size'),
          schemaLiteral('time'),
          schemaLiteral('none'),
        ],
        { description: 'Sort key. Default: name.' },
      ),
    ),
    timeStyle: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('full-iso'),
          schemaLiteral('long-iso'),
          schemaLiteral('iso'),
          schemaLiteral('locale'),
        ],
        { description: 'Timestamp style (`--time-style`).' },
      ),
    ),
    versionSort: schemaOptional(schemaBoolean({ description: 'Natural version sort (`-v`).' })),
  },
  { additionalProperties: false },
);
export type ListingCollector = (job: Ro<{ path: ListingPath; view: ListingView }>) => Promise<string[]>;
