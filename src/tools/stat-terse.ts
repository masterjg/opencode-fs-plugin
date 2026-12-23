import { SIXTEEN, THOUSAND } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { num } from '../core/fsutil.js';
import type { StatView } from './stat-format.js';

/** Renders the terse single-line format. @param view - Requested path and stats. @returns One space-separated line. */
export const terseFormat = (view: DeepReadonly<StatView>): string => {
  const { requested, stats } = view;
  return [
    requested,
    num(stats.size),
    num(stats.blocks),
    num(stats.mode).toString(SIXTEEN),
    num(stats.uid),
    num(stats.gid),
    num(stats.dev),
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
