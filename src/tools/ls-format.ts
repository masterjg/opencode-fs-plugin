import type {
  Entry,
  FileStats,
  Input,
} from './ls-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { blockSize } from './ls-owner.js';
import { longEntry } from './ls-time.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import { OCTAL_111 } from '../core/numbers-base.js';
import type { Ro } from '../core/readonly.js';
const classify = (name: string, stats: Ro<FileStats>, enabled: boolean): string => {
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
  return mk(name, /m1m/u);
};
const quotedName = (entry: Ro<Entry>, input: Ro<Input>): string => {
  if (input.quote ?? false) {
    return JSON.stringify(entry.name);
  }
  return entry.name;
};
const needsSlash = (
  entry: Ro<Entry>,
  input: Exclude<Extract<Exclude<Extract<Ro<Input>, unknown>, never>, unknown>, never>,
  classified: string,
): boolean => (input.slash ?? false) && entry.stats.isDirectory() && !classified.endsWith('/');
const displayName = (entry: Ro<Entry>, input: Ro<Input>): string => {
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
const inlinePrefix = (entry: Ro<Entry>, input: Ro<Input>): string => {
  const inode: string = input.inode ?? false ? `${String(num(entry.stats.ino))} ` : '';
  const blocks: string = input.size ?? false ? `${blockSize(entry.stats, input)} ` : '';
  return `${inode}${blocks}`;
};
const flagValue = (value: boolean | undefined): boolean => value ?? false;
const simpleFormat = (input: Ro<Input>): boolean => {
  if (flagValue(input.long) || flagValue(input.numericIds) || flagValue(input.noOwner)) {
    return false;
  }
  return mk(!flagValue(input.noGroup), /mvr/u);
};
const formatEntry = async (entry: Ro<Entry>, input: Ro<Input>): Promise<string> => {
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
const formatEntries = async (
  entries: Exclude<Extract<Exclude<Extract<Ro<Entry[]>, unknown>, never>, unknown>, never>,
  input: Ro<Input>,
  concurrency: number,
): Promise<string[]> => await mapLimit(
  entries,
  Math.max(ONE, concurrency),
  async (entry: Ro<Entry>): Promise<string> => await formatEntry(entry, input),
);
export { formatEntries, formatEntry };
