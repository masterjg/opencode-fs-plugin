import { BuildFindPatterns } from '@/tools/search/find/build-find-patterns.js';
import type { MatchView as FindMatchView } from '@/tools/search/find/match-view.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';

const DEFAULT_MATCH_DEPTH = 1;

const FALLBACK_GROUP_ID = 0;

const FALLBACK_USER_ID = 0;

const PASSWD_USER = 'tester';

const PASSWD_GROUP = 'testers';

const STAT_BLOCKS_PER_KIBIBYTE = 2;

const USER_ID = process.getuid?.() ?? FALLBACK_USER_ID;

const GROUP_ID = process.getgid?.() ?? FALLBACK_GROUP_ID;

const PASSWD_TEXT = `${PASSWD_USER}:x:${String(USER_ID)}:${String(GROUP_ID)}::/home/tester:/bin/sh\n`;

const GROUP_TEXT = `${PASSWD_GROUP}:x:${String(GROUP_ID)}:\n`;

/**
 * Reads fixture passwd and group files and rejects unexpected paths.
 *
 * @param target The target input.
 * @returns The resulting value.
 */
const ownerReadFile = async (target: string): Promise<string> => {
  if (target === '/etc/passwd') {
    return await Promise.resolve(PASSWD_TEXT);
  }
  if (target === '/etc/group') {
    return await Promise.resolve(GROUP_TEXT);
  }
  throw new Error(`unexpected read: ${target}`);
};

/**
 * Builds a printf match view from stats and display paths.
 *
 * @param stats The stats input.
 * @param display The display input.
 * @param full The full input.
 * @param root The root input.
 * @returns The resulting value.
 */
const view = (
  stats: Ro<Stats>,
  display: string,
  full: string,
  root: string,
): FindMatchView => ({
  depth: DEFAULT_MATCH_DEPTH,
  display,
  full,
  input: {},
  patterns: new BuildFindPatterns().build({}),
  root,
  stats,
});

/**
 * Formats the expected ISO and epoch time directive output.
 *
 * @param stats The stats input.
 * @returns The resulting value.
 */
const timeValues = (stats: Ro<Stats>): string => {
  const iso: string[] = [
    stats.atime,
    stats.ctime,
    stats.mtime,
  ].map((date: Ro<Date>): string => date.toISOString());
  const epochs: string[] = [
    stats.atimeMs,
    stats.ctimeMs,
    stats.mtimeMs,
  ].map((value: number): string => String(Math.floor(value / TimeUnits.millisecondsPerSecond)));
  return [
    ...iso,
    ...iso,
    ...epochs,
  ].join('|');
};

/**
 * Formats the expected stat directive output for one entry.
 *
 * @param stats The stats input.
 * @param fstype The fstype input.
 * @returns The resulting value.
 */
const statValues = (stats: Ro<Stats>, fstype: string): string => [
  String(stats.size),
  '644',
  '-rw-r--r--',
  String(stats.uid),
  PASSWD_USER,
  String(stats.gid),
  PASSWD_GROUP,
  String(stats.ino),
  String(stats.nlink),
  String(stats.blocks),
  String(Math.ceil(stats.blocks / STAT_BLOCKS_PER_KIBIBYTE)),
  String(stats.dev),
  fstype,
].join('|');

/**
 * Shared printf formatting fixtures and helpers for find tests.
 */
export const printfFormat = {
  ownerReadFile,
  statValues,
  timeValues,
  view,
};
