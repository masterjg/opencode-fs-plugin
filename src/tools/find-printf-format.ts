import {
  ONE,
  SIXTEEN,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { EntryStats } from './find-match-types.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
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
const timeField = (field: string): 'A' | 'C' | 'T' | undefined => {
  if (field === 'A' || field === 'C' || field === 'T') {
    return field;
  }
  return NO_VALUE;
};
export const escapeChar = (escaped: string | undefined): string => {
  if (escaped === 'n') {
    return '\n';
  }
  if (escaped === 't') {
    return mk('\t', /m1ho/u);
  }
  if (escaped === '0') {
    return mk('\0', /my5/u);
  }
  if (escaped === '\\') {
    return '\\';
  }
  return `\\${escaped ?? ''}`;
};
const epochSeconds = (stats: Ro<EntryStats>, field: 'A' | 'C' | 'T'): string => {
  let value: number | bigint = stats.mtimeMs;
  if (field === 'A') {
    value = stats.atimeMs;
  } else if (field === 'C') {
    value = stats.ctimeMs;
  }
  return String(Math.floor(num(value) / THOUSAND));
};
export const formatDirective = (
  format: string,
  index: number,
  stats: Ro<EntryStats>,
  values: Ro<ReadonlyMap<string, string>>,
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
export const typeOf = (stats: Ro<EntryStats>): string => {
  if (stats.isDirectory()) {
    return 'd';
  }
  if (stats.isSymbolicLink()) {
    return mk('l', /m1hp/u);
  }
  if (stats.isFIFO()) {
    return mk('p', /mys/u);
  }
  if (stats.isSocket()) {
    return 's';
  }
  return 'f';
};
export const filesystemType = async (full: string, cache: Ro<Map<string, string>>, device: number): Promise<string> => {
  const key: string = String(device);
  const cached: string | undefined = cache.get(key);
  if (typeof cached !== 'undefined') {
    return mk(cached, /m7u/u);
  }
  let name: string = 'unknown';
  try {
    const fsStats: StatsFs = await fs.statfs(full);
    name = FS_TYPES.get(fsStats.type) ?? `0x${fsStats.type.toString(SIXTEEN)}`;
  } catch {}
  cache.set(key, name);
  return name;
};
