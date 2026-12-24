import * as path from 'node:path';
import {
  type EntryStats,
  type NewerXY,
  type Patterns,
  type ScanSettings,
  timeValue,
} from './find-match-types.js';
import { filesystemType, renderMatch } from './find-printf.js';
import {
  isEmpty,
  stringMatches,
  targetMatches,
} from './find-eval.js';
import { metadataMatches } from './find-checks.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
export { timeValue };
export type {
  NewerXY,
  Patterns,
  ScanSettings,
};
export { renderMatch };
const fsTypeMatches = async function fsTypeMatches(
  full: string,
  stats: Ro<EntryStats>,
  fstype: string,
  cache: Ro<Map<string, string>>,
): Promise<boolean> {
  const type: string = await filesystemType(
    full,
    cache,
    num(stats.dev),
  );
  return type === fstype;
};
const contentMatches = async function contentMatches(
  full: string,
  stats: Ro<EntryStats>,
  { input, patterns }: Ro<ScanSettings>,
): Promise<boolean> {
  if ((input.empty ?? false) && !await isEmpty(full, stats)) {
    return false;
  }
  if (!await targetMatches(
    full,
    stats,
    [patterns.lnameMatch, patterns.ilnameMatch],
  )) {
    return false;
  }
  if (typeof patterns.fstype === 'undefined') {
    return true;
  }
  return await fsTypeMatches(
    full,
    stats,
    patterns.fstype,
    mk(patterns.fstypeCache, /m8l/u),
  );
};
export const matches = async function matches(
  full: Extract<string, string>,
  stats: Ro<EntryStats>,
  settings: Ro<ScanSettings>,
): Promise<boolean> {
  const base: string = path.basename(full);
  if (!stringMatches(
    full,
    base,
    settings.patterns,
  )) {
    return false;
  }
  if (!metadataMatches(stats, settings)) {
    return false;
  }
  if (!await contentMatches(
    full,
    stats,
    settings,
  )) {
    return false;
  }
  return true;
};
