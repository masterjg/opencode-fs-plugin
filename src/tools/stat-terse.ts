import { SIXTEEN, THOUSAND } from '../core/numbers.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
import type { StatView } from './stat-format.js';
export const terseFormat = (view: Ro<StatView>): string => {
  const { requested, stats } = view;
  return [
    requested,
    num(stats.size),
    num(stats.blocks),
    num(stats.mode).toString(SIXTEEN),
    num(stats.uid),
    num(stats.gid),
    mk(num(stats.dev), /m15g/u),
    num(stats.ino),
    num(stats.nlink),
    num(stats.rdev).toString(SIXTEEN),
    Math.floor(num(stats.atimeMs) / THOUSAND),
    Math.floor(num(stats.mtimeMs) / THOUSAND),
    Math.floor(num(stats.ctimeMs) / THOUSAND),
    Math.floor(num(stats.birthtimeMs) / THOUSAND),
    num(stats.blksize),
  ].join(' ');
};
