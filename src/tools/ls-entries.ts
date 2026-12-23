import * as path from 'node:path';
import type {
  Entry,
  FileStats,
  Input,
  ListingCollector,
  ListingDir,
  ListingView,
} from './ls-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import picomatch from 'picomatch';
import { sortEntries } from './ls-sort.js';

/**
 * Adds a symlink target to an entry when the entry is a link.
 *
 * @param entry - Listing entry.
 * @returns Entry carrying its symlink target, when any.
 */
export const withLink = async (entry: DeepReadonly<Entry>): Promise<Entry> => {
  if (!entry.stats.isSymbolicLink()) {
    return entry;
  }
  const link: string | undefined = await fs.readlink(entry.full).catch((): undefined => NO_VALUE);
  return typeof link === 'undefined' ? entry : { ...entry, link };
};

/**
 * Reads the raw entry names of a directory.
 *
 * @param full - Directory path.
 * @returns Entry names.
 */
const readNames = async (full: string): Promise<string[]> => {
  try {
    return await fs.readdir(full);
  } catch (error: unknown) {
    throw fromErrno(error, 'access');
  }
};

/**
 * Drop hidden, `.` and `..` names, then apply the hide/ignore filters.
 *
 * @param names - Raw entry names.
 * @param input - Tool input.
 * @returns Visible names.
 */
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
  const hidden: picomatch.Matcher[] | undefined = input.hide?.map(
    (pattern: string): picomatch.Matcher => picomatch(pattern, { dot: true }),
  );
  const ignored: picomatch.Matcher[] | undefined = input.ignore?.map(
    (pattern: string): picomatch.Matcher => picomatch(pattern, { dot: true }),
  );
  return visible.filter(
    (name: string): boolean => !(hidden?.some((match: picomatch.Matcher): boolean => match(name)) ?? false)
      && !(ignored?.some((match: picomatch.Matcher): boolean => match(name)) ?? false),
  );
};

/**
 * Stat every name in bounded sequence, skipping vanished entries.
 *
 * @param full - Directory path.
 * @param names - Entry names.
 * @returns Entries in input order.
 */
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

/**
 * Read, filter and sort the entries of a directory.
 *
 * @param full - Directory path.
 * @param input - Tool input.
 * @returns Sorted entries.
 */
export const readEntries = async (full: string, input: DeepReadonly<Input>): Promise<Entry[]> => {
  const names: string[] = await readNames(full);
  const filtered: string[] = filterNames(names, input);
  const entries: Entry[] = await entryStats(full, filtered);
  return sortEntries(entries, input);
};

/**
 * Sum the allocated block counts of a listing.
 *
 * @param entries - Listing entries.
 * @returns Total blocks.
 */
export const totalBlocks = (entries: DeepReadonly<Entry[]>): number => entries.reduce(
  (sum: number, entry: DeepReadonly<Entry>): number => sum + num(entry.stats.blocks),
  ZERO,
);

/**
 * Check whether an entry is a subdirectory worth recursing into.
 *
 * @param entry - Directory entry.
 * @returns True for a real subdirectory.
 */
const isRecursible = (entry: DeepReadonly<Entry>): boolean => {
  if (entry.name === '.' || entry.name === '..') {
    return false;
  }
  return entry.stats.isDirectory();
};

/**
 * Renders the recursive subdirectory listings of a directory block.
 *
 * @param view - Run context and tool input.
 * @param dir - Parent path and its entries.
 * @param depth - Parent recursion depth.
 * @param collector - Collector for child entries.
 * @returns Child listing lines.
 */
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
