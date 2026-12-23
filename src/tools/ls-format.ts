import type {
  Entry,
  FileStats,
  Input,
} from './ls-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { blockSize } from './ls-owner.js';
import type { DeepReadonly } from '../core/readonly.js';
import { longEntry } from './ls-time.js';
import { mapLimit } from '../core/parallel.js';
import { num } from '../core/fsutil.js';
import { OCTAL_111 } from '../core/numbers-base.js';

/**
 * Append the `-F` file type indicator.
 *
 * @param name - Entry name.
 * @param stats - Entry stats.
 * @param enabled - Whether the indicator is requested.
 * @returns Classified name.
 */
const classify = (name: string, stats: DeepReadonly<FileStats>, enabled: boolean): string => {
  if (!enabled) {
    return name;
  }
  if (stats.isDirectory()) {
    return `${name}/`;
  }
  if (stats.isSymbolicLink()) {
    return `${name}@`;
  }
  if (stats.isFIFO()) {
    return `${name}|`;
  }
  if (stats.isSocket()) {
    return `${name}=`;
  }
  if (bitwiseAnd(num(stats.mode), OCTAL_111) !== ZERO) {
    return `${name}*`;
  }
  return name;
};

/**
 * Renders the quoted display name.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @returns Display name.
 */
const quotedName = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  if (input.quote ?? false) {
    return JSON.stringify(entry.name);
  }
  return entry.name;
};

const needsSlash = (
  entry: DeepReadonly<Entry>,
  input: DeepReadonly<Input>,
  classified: string,
): boolean => (input.slash ?? false) && entry.stats.isDirectory() && !classified.endsWith('/');

const displayName = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  const classified: string = classify(
    quotedName(entry, input),
    entry.stats,
    input.classify ?? false,
  );
  return needsSlash(
    entry,
    input,
    classified,
  )
    ? `${classified}/`
    : classified;
};

/**
 * Render the inline prefix for short listings.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @returns Inode and block prefix.
 */
const inlinePrefix = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  const inode: string = input.inode ?? false ? `${String(num(entry.stats.ino))} ` : '';
  const blocks: string = input.size ?? false ? `${blockSize(entry.stats, input)} ` : '';
  return `${inode}${blocks}`;
};

const flagValue = (value: boolean | undefined): boolean => value ?? false;

const simpleFormat = (input: DeepReadonly<Input>): boolean => {
  if (flagValue(input.long) || flagValue(input.numericIds) || flagValue(input.noOwner)) {
    return false;
  }
  return !flagValue(input.noGroup);
};

const formatEntry = async (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): Promise<string> => {
  const name: string = displayName(entry, input);
  if (simpleFormat(input)) {
    return `${inlinePrefix(entry, input)}${name}`;
  }
  return await longEntry(
    entry,
    input,
    name,
  );
};

/**
 * Render every entry in bounded parallel.
 *
 * @param entries - Listing entries.
 * @param input - Tool input.
 * @param concurrency - Parallel bound.
 * @returns Rendered lines in input order.
 */
const formatEntries = async (
  entries: DeepReadonly<Entry[]>,
  input: DeepReadonly<Input>,
  concurrency: number,
): Promise<string[]> => await mapLimit(
  entries,
  Math.max(ONE, concurrency),
  async (entry: DeepReadonly<Entry>): Promise<string> => await formatEntry(entry, input),
);

export { formatEntries, formatEntry };
