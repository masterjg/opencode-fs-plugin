import {
  ONE,
  SIXTEEN,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { EntryStats } from './find-match-types.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import type { StatsFs } from 'node:fs';

const FS_TYPES: Map<number, string> = new Map(
  [
    'ef53=ext4,58465342=xfs,9123683e=btrfs,6969=nfs,ff534d42=cifs,fe534d42=smb2,01021994=tmpfs,',
    '794c7630=overlay,65735546=fuse,9fa0=proc,62656572=sysfs,1cd1=devtmpfs,01021997=9p,',
    '858458f6=ramfs,73717368=squashfs,2fc12fc1=zfs,4d44=vfat,2011bab0=exfat',
  ].join('')
    .split(',')
    .map((entry: string): [number, string] => {
      const at: number = entry.indexOf('=');
      return [Number.parseInt(entry.slice(ZERO, at), 16), entry.slice(at + ONE)];
    }),
);

/**
 * Narrows a directive character to a supported time field.
 *
 * @param field - Directive character.
 * @returns The time field, or undefined when unsupported.
 */
const timeField = (field: string): 'A' | 'C' | 'T' | undefined => {
  if (field === 'A' || field === 'C' || field === 'T') {
    return field;
  }
  return NO_VALUE;
};

/**
 * Expands one backslash escape in a `-printf` format.
 *
 * @param escaped - Character following the backslash.
 * @returns The decoded character or the literal escape.
 */
export const escapeChar = (escaped: string | undefined): string => {
  if (escaped === 'n') {
    return '\n';
  }
  if (escaped === 't') {
    return '\t';
  }
  if (escaped === '0') {
    return '\0';
  }
  if (escaped === '\\') {
    return '\\';
  }
  return `\\${escaped ?? ''}`;
};

/**
 * Renders a time field as whole epoch seconds.
 *
 * @param stats - Entry stats.
 * @param field - Time field letter.
 * @returns The epoch-seconds token.
 */
const epochSeconds = (stats: DeepReadonly<EntryStats>, field: 'A' | 'C' | 'T'): string => {
  let value: number | bigint = stats.mtimeMs;
  if (field === 'A') {
    value = stats.atimeMs;
  } else if (field === 'C') {
    value = stats.ctimeMs;
  }
  return String(Math.floor(num(value) / THOUSAND));
};

/**
 * Expands one `%` directive starting at `index`.
 *
 * @param format - Whole format string.
 * @param index - Index of the `%` character.
 * @param stats - Entry stats.
 * @param values - Pre-rendered single-character tokens.
 * @returns The replacement text and the last consumed index.
 */
export const formatDirective = (
  format: string,
  index: number,
  stats: DeepReadonly<EntryStats>,
  values: DeepReadonly<ReadonlyMap<string, string>>,
): { index: number; text: string } => {
  const next: string | undefined = format[index + ONE];
  if (typeof next === 'undefined') {
    return { index, text: '%' };
  }
  if (next === '%') {
    return { index: index + ONE, text: '%' };
  }
  const time: 'A' | 'C' | 'T' | undefined = timeField(next);
  if (typeof time !== 'undefined' && format[index + TWO] === '@') {
    return { index: index + TWO, text: epochSeconds(stats, time) };
  }
  return { index: index + ONE, text: values.get(next) ?? `%${next}` };
};

/**
 * Maps entry stats to a single GNU type letter.
 *
 * @param stats - Entry stats.
 * @returns `d`, `l`, `p`, `s` or `f` for a regular file.
 */
export const typeOf = (stats: DeepReadonly<EntryStats>): string => {
  if (stats.isDirectory()) {
    return 'd';
  }
  if (stats.isSymbolicLink()) {
    return 'l';
  }
  if (stats.isFIFO()) {
    return 'p';
  }
  if (stats.isSocket()) {
    return 's';
  }
  return 'f';
};

/**
 * Resolves and caches the filesystem type name for a device.
 *
 * @param full - Path used for the `statfs` probe.
 * @param cache - Per-run device-to-name cache.
 * @param device - Device number used as the cache key.
 * @returns The known name, a hex fallback, or `unknown`.
 */
export const filesystemType = async (
  full: string,
  cache: DeepReadonly<Map<string, string>>,
  device: number,
): Promise<string> => {
  const key: string = String(device);
  const cached: string | undefined = cache.get(key);
  if (typeof cached !== 'undefined') {
    return cached;
  }
  let name: string = 'unknown';
  try {
    const fsStats: StatsFs = await fs.statfs(full);
    name = FS_TYPES.get(fsStats.type) ?? `0x${fsStats.type.toString(SIXTEEN)}`;
  } catch {}
  cache.set(key, name);
  return name;
};
