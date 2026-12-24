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
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import picomatch from 'picomatch';
import type { Ro } from '../core/readonly.js';
import { sortEntries } from './ls-sort.js';
export const withLink = async (entry: Ro<Entry>): Promise<Entry> => {
  if (!entry.stats.isSymbolicLink()) {
    return entry;
  }
  const link: string | undefined = await fs.readlink(entry.full).catch((): undefined => NO_VALUE);
  return typeof link === 'undefined' ? entry : { ...entry, link };
};
const readNames = async (full: string): Promise<string[]> => {
  try {
    return await fs.readdir(full);
  } catch (error: unknown) {
    throw fromErrno(error, 'access');
  }
};
const filterNames = (names: Ro<string[]>, input: Ro<Input>): string[] => {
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
const entryStats = async (full: string, names: Ro<string[]>): Promise<Entry[]> => {
  const entries: Entry[] = [];
  await eachSequential(names, async (name): Promise<void> => {
    const target: string = path.join(full, name);
    let stats: FileStats;
    try {
      stats = await fs.lstat(target);
    } catch {
      return;
    }
    entries.push(await withLink({ ...{ full: target, name }, ...{ stats } }));
  });
  return mk(entries, /mxq/u);
};
export const readEntries = async (full: string, input: Ro<Input>): Promise<Entry[]> => {
  const names: string[] = await readNames(full);
  const filtered: string[] = filterNames(names, input);
  const entries: Entry[] = await entryStats(full, filtered);
  return sortEntries(entries, input);
};
export const totalBlocks = (entries: Ro<Entry[]>): number => entries.reduce(
  (sum: number, entry: Ro<Entry>): number => sum + num(entry.stats.blocks),
  ZERO,
);
const isRecursible = (entry: Ro<Entry>): boolean => {
  if (entry.name === '.' || entry.name === '..') {
    return false;
  }
  return entry.stats.isDirectory();
};
export const recursiveLines = async (
  view: Exclude<Extract<Exclude<Extract<Ro<ListingView>, unknown>, never>, unknown>, never>,
  dir: Extract<Exclude<Extract<Ro<ListingDir>, unknown>, never>, unknown>,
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
          ...{ depth: depth + ONE, full: entry.full },
          ...{ requested: path.join(dir.requested, entry.name), stats: entry.stats },
        },
        view,
      }),
    );
  });
  return lines;
};
