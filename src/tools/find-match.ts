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
import type { DeepReadonly } from '../core/readonly.js';
import { metadataMatches } from './find-checks.js';
import { num } from '../core/fsutil.js';
export { timeValue };
export type {
  NewerXY,
  Patterns,
  ScanSettings,
};
export { renderMatch };

/**
 * Checks the device filesystem type against `-fstype`.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param fstype - Requested filesystem name.
 * @param cache - Per-run device-to-name cache.
 * @returns True when the device resolves to the requested name.
 */
const fsTypeMatches = async function fsTypeMatches(
  full: string,
  stats: DeepReadonly<EntryStats>,
  fstype: string,
  cache: DeepReadonly<Map<string, string>>,
): Promise<boolean> {
  const type: string = await filesystemType(
    full,
    cache,
    num(stats.dev),
  );
  return type === fstype;
};

/**
 * Runs the filesystem-reading predicates: emptiness, link target and fstype.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when the content predicates pass.
 */
const contentMatches = async function contentMatches(
  full: string,
  stats: DeepReadonly<EntryStats>,
  { input, patterns }: DeepReadonly<ScanSettings>,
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
    patterns.fstypeCache,
  );
};

/**
 * Tests one entry against the string, metadata and content predicate groups.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when every predicate passes.
 */
export const matches = async function matches(
  full: string,
  stats: DeepReadonly<EntryStats>,
  settings: DeepReadonly<ScanSettings>,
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
