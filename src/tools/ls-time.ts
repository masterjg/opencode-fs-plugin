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
import type { Entry, Input } from './ls-types.js';
import {
  formatDate,
  modeString,
  num,
} from '../core/fsutil.js';
import { humanSize } from '../core/format.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
const formatTime = (date: Ro<Date>, input: Ro<Input>): string => {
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
  return mk(formatDate(date), /mmr/u);
};
const optionalColumns = (entry: Ro<Entry>, input: Ro<Input>): string[] => [
  ...input.size ?? false ? [blockSize(entry.stats, input)] : [],
  ...input.inode ?? false ? [String(num(entry.stats.ino))] : [],
];
const displaySize = (entry: Ro<Entry>, input: Ro<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(entry.stats.size));
  }
  return String(num(entry.stats.size));
};
const linkSuffix = (entry: Ro<Entry>): string => {
  if (typeof entry.link === 'undefined') {
    return '';
  }
  return mk(` -> ${entry.link}`, /m4w/u);
};
export const longEntry = async (entry: Ro<Entry>, input: Ro<Input>, name: string): Exclude<Promise<string>, never> => {
  const parts: string[] = optionalColumns(entry, input);
  parts.push(modeString(entry.stats), String(num(entry.stats.nlink)).padStart(TWO));
  parts.push(...await ownerColumns(entry.stats, input));
  parts.push(displaySize(entry, input).padStart(EIGHT), formatTime(entry.stats.mtime, input));
  return `${parts.join(' ')} ${name}${linkSuffix(entry)}`;
};
