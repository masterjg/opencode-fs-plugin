import * as path from 'node:path';
import type {
  Entry,
  FileStats,
  Input,
  ListingCollector,
  ListingDir,
  ListingView,
  SortKey,
} from './ls-types.js';
import {
  lookupGroup,
  lookupUser,
  num,
} from '../core/fsutil.js';
import {
  NUMBER_512,
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { humanSize } from '../core/format.js';
import { NO_VALUE } from '../core/absent.js';
import picomatch from 'picomatch';
import { versionCompare } from './sort.js';

/** Adds a symlink target to an entry when the entry is a link. @param entry - Listing entry. @returns Entry carrying its symlink target, when any. */
export const withLink = async (entry: DeepReadonly<Entry>): Promise<Entry> => {
  if (!entry.stats.isSymbolicLink()) {
    return entry;
  }
  const link: string | undefined = await fs.readlink(entry.full).catch((): undefined => NO_VALUE);
  return typeof link === 'undefined' ? entry : { ...entry, link };
};

/** Reads the raw entry names of a directory. @param full - Directory path. @returns Entry names. */
const readNames = async (full: string): Promise<string[]> => {
  try {
    return await fs.readdir(full);
  } catch (error: unknown) {
    throw fromErrno(error, 'access');
  }
};

/** Drop the hidden, `.` and `..` names, then apply the hide/ignore filters. @param names - Raw entry names. @param input - Tool input. @returns Visible names. */
const filterNames = (names: DeepReadonly<string[]>, input: DeepReadonly<Input>): string[] => {
  let visible: string[];
  if (input.all ?? false) {
    visible = [
      '.',
      '..',
      ...names,
    ];
  } else if (input.almostAll ?? false) {
    visible = [...names];
  } else {
    visible = names.filter((name: string): boolean => !name.startsWith('.'));
  }
  const hidden: picomatch.Matcher[] | undefined = input.hide?.map((pattern: string): picomatch.Matcher =>
    picomatch(pattern, { dot: true }));
  const ignored: picomatch.Matcher[] | undefined = input.ignore?.map((pattern: string): picomatch.Matcher =>
    picomatch(pattern, { dot: true }));
  return visible.filter(
    (name: string): boolean =>
      !(hidden?.some((match: picomatch.Matcher): boolean => match(name)) ?? false)
      && !(ignored?.some((match: picomatch.Matcher): boolean => match(name)) ?? false),
  );
};

/** Stat every name in bounded sequence, skipping vanished entries. @param full - Directory path. @param names - Entry names. @returns Entries in input order. */
const entryStats = async (full: string, names: DeepReadonly<string[]>): Promise<Entry[]> => {
  const entries: Entry[] = [];
  await eachSequential(names, async (name): Promise<void> => {
    const target: string = path.join(full, name);
    let stats: FileStats;
    try {
      stats = await fs.lstat(target);
    } catch {
      return;
    }
    entries.push(
      await withLink({
        full: target,
        name,
        stats,
      }),
    );
  });
  return entries;
};

/** Sort entries by the requested key. @param entries - Listing entries. @param input - Tool input. @returns Sorted entries. */
const compareByExtension = function compareByExtension(left: DeepReadonly<Entry>, right: DeepReadonly<Entry>): number {
  return path.extname(left.name).localeCompare(path.extname(right.name));
};

const compareByKey = function compareByKey(
  left: DeepReadonly<Entry>,
  right: DeepReadonly<Entry>,
  sortBy: SortKey,
  input: DeepReadonly<Input>,
): number {
  if (input.versionSort ?? false) {
    return versionCompare(left.name, right.name);
  }
  if (sortBy === 'size') {
    return num(left.stats.size) - num(right.stats.size);
  }
  if (sortBy === 'time') {
    return num(left.stats.mtimeMs) - num(right.stats.mtimeMs);
  }
  return left.name.localeCompare(right.name);
};

const sortComparator = function sortComparator(
  input: DeepReadonly<Input>,
  sortBy: SortKey,
): (left: DeepReadonly<Entry>, right: DeepReadonly<Entry>) => number {
  return (left: DeepReadonly<Entry>, right: DeepReadonly<Entry>): number => {
    if (input.extensionSort ?? false) {
      const extension: number = compareByExtension(left, right);
      if (extension !== ZERO) {
        return extension;
      }
    }
    return compareByKey(
      left,
      right,
      sortBy,
      input,
    );
  };
};

const needsSorting = function needsSorting(input: DeepReadonly<Input>, sortBy: SortKey): boolean {
  return sortBy !== 'none' || (input.versionSort ?? false) || (input.extensionSort ?? false);
};

const sortEntries = (entries: DeepReadonly<Entry[]>, input: DeepReadonly<Input>): Entry[] => {
  const sortBy: SortKey = input.sortBy ?? 'name';
  const sorted: Entry[] = [...entries];
  if (needsSorting(input, sortBy)) {
    sorted.sort(sortComparator(input, sortBy));
  }
  if (input.reverse ?? false) {
    sorted.reverse();
  }
  if (input.groupDirectoriesFirst ?? false) {
    sorted.sort(
      (left: DeepReadonly<Entry>, right: DeepReadonly<Entry>): number =>
        Number(right.stats.isDirectory()) - Number(left.stats.isDirectory()),
    );
  }
  return sorted;
};

/** Read, filter and sort the entries of a directory. @param full - Directory path. @param input - Tool input. @returns Sorted entries. */
export const readEntries = async (full: string, input: DeepReadonly<Input>): Promise<Entry[]> =>
  sortEntries(await entryStats(full, filterNames(await readNames(full), input)), input);

/** Sum the allocated block counts of a listing. @param entries - Listing entries. @returns Total blocks. */
export const totalBlocks = (entries: DeepReadonly<Entry[]>): number =>
  entries.reduce((sum: number, entry: DeepReadonly<Entry>): number => sum + num(entry.stats.blocks), ZERO);

/** Check whether an entry is a subdirectory worth recursing into. @param entry - Directory entry. @returns True for a real subdirectory. */
const isRecursible = (entry: DeepReadonly<Entry>): boolean =>
  entry.name !== '.' && entry.name !== '..' && entry.stats.isDirectory();

/** Renders the recursive subdirectory listings of a directory block. @param view - Run context and tool input. @param dir - Parent path and its entries. @param depth - Parent recursion depth. @param collector - Collector for child entries. @returns Child listing lines. */
export const recursiveLines = async (
  view: DeepReadonly<ListingView>,
  dir: DeepReadonly<ListingDir>,
  depth: number,
  collector: ListingCollector,
): Promise<string[]> => {
  if (!(view.input.recursive ?? false)) {
    return [];
  }
  const lines: string[] = [];
  await eachSequential(dir.entries, async (entry): Promise<void> => {
    if (!isRecursible(entry)) {
      return;
    }
    lines.push('', `${dir.requested === '.' ? entry.name : `${dir.requested}/${entry.name}`}:`);
    lines.push(
      ...await collector({
        path: {
          depth: depth + ONE,
          full: entry.full,
          requested: path.join(dir.requested, entry.name),
          stats: entry.stats,
        },
        view,
      }),
    );
  });
  return lines;
};

/** Build the owner and group columns. @param stats - Entry stats. @param input - Tool input. @returns Owner and group columns. */
const identityName = async function identityName(
  id: number,
  numeric: boolean,
  lookup: (value: number) => Promise<string>,
): Promise<string> {
  return numeric ? String(id) : await lookup(id);
};

const identityColumns = function identityColumns(input: DeepReadonly<Input>, owner: string, group: string): string[] {
  const owners: readonly string[] = input.noOwner ?? false ? [] : [owner];
  const groups: readonly string[] = input.noGroup ?? false ? [] : [group];
  return [...owners, ...groups];
};

export const ownerColumns = async (stats: DeepReadonly<FileStats>, input: DeepReadonly<Input>): Promise<string[]> => {
  const numeric: boolean = input.numericIds ?? false;
  const owner: string = await identityName(
    num(stats.uid),
    numeric,
    lookupUser,
  );
  const group: string = await identityName(
    num(stats.gid),
    numeric,
    lookupGroup,
  );
  return identityColumns(
    input,
    owner,
    group,
  );
};

/** Render the allocated-block column. @param stats - Entry stats. @param input - Tool input. @returns Block count column. */
export const blockSize = (stats: DeepReadonly<FileStats>, input: DeepReadonly<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(stats.blocks) * NUMBER_512);
  }
  return String(Math.ceil(num(stats.blocks) / TWO));
};
