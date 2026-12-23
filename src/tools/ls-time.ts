import { blockSize, ownerColumns } from './ls-owner.js';
import {
  EIGHT,
  ELEVEN,
  FIVE,
  NUMBER_23,
  SIXTEEN,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type {
  Entry,
  Input,
} from './ls-types.js';
import {
  formatDate,
  modeString,
  num,
} from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { humanSize } from '../core/format.js';

/**
 * Render the timestamp column.
 *
 * @param date - Modification time.
 * @param input - Tool input.
 * @returns Timestamp column.
 */
const formatTime = (date: DeepReadonly<Date>, input: DeepReadonly<Input>): string => {
  if ((input.fullTime ?? false) || input.timeStyle === 'full-iso') {
    const iso: string = date.toISOString();
    return `${iso.slice(ZERO, TEN)} ${iso.slice(ELEVEN, NUMBER_23)}000000 +0000`;
  }
  if (input.timeStyle === 'long-iso') {
    return date.toISOString().slice(ZERO, SIXTEEN)
      .replace('T', ' ');
  }
  if (input.timeStyle === 'iso') {
    const iso: string = date.toISOString();
    return `${iso.slice(FIVE, TEN)} ${iso.slice(ELEVEN, SIXTEEN)}`;
  }
  return formatDate(date);
};

/**
 * Render the optional inode and block columns.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @returns Optional columns.
 */
const optionalColumns = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string[] => [
  ...input.size ?? false ? [blockSize(entry.stats, input)] : [],
  ...input.inode ?? false ? [String(num(entry.stats.ino))] : [],
];

const displaySize = (entry: DeepReadonly<Entry>, input: DeepReadonly<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(entry.stats.size));
  }
  return String(num(entry.stats.size));
};

const linkSuffix = (entry: DeepReadonly<Entry>): string => {
  if (typeof entry.link === 'undefined') {
    return '';
  }
  return ` -> ${entry.link}`;
};

/**
 * Render the long listing form of one entry.
 *
 * @param entry - Listing entry.
 * @param input - Tool input.
 * @param name - Rendered display name.
 * @returns Long-format line.
 */
export const longEntry = async (
  entry: DeepReadonly<Entry>,
  input: DeepReadonly<Input>,
  name: string,
): Promise<string> => {
  const parts: string[] = optionalColumns(entry, input);
  parts.push(modeString(entry.stats), String(num(entry.stats.nlink)).padStart(TWO));
  parts.push(...await ownerColumns(entry.stats, input));
  parts.push(displaySize(entry, input).padStart(EIGHT), formatTime(entry.stats.mtime, input));
  return `${parts.join(' ')} ${name}${linkSuffix(entry)}`;
};
