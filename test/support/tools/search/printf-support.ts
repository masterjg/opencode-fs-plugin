import { BuildFindPatterns } from '@/tools/search/find/build-find-patterns.js';
import type { MatchView as FindMatchView } from '@/tools/search/find/match-view.js';
import { findSupport } from '@support/tools/search/find-support.js';
import { FormatFindPrintf } from '@/tools/search/find/expressions/format-find-printf.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';

const DEFAULT_MATCH_DEPTH = 1;

const FALLBACK_GROUP_ID = 0;

const FALLBACK_USER_ID = 0;

const FILE_MODE = 0o644;

const PASSWD_USER = 'tester';

const PASSWD_GROUP = 'testers';

const STAT_BLOCKS_PER_KIBIBYTE = 2;

const USER_ID = process.getuid?.() ?? FALLBACK_USER_ID;

const GROUP_ID = process.getgid?.() ?? FALLBACK_GROUP_ID;

const PASSWD_TEXT = `${PASSWD_USER}:x:${String(USER_ID)}:${String(GROUP_ID)}::/home/tester:/bin/sh\n`;

const GROUP_TEXT = `${PASSWD_GROUP}:x:${String(GROUP_ID)}:\n`;

interface PrintfContext {
  readonly format: FormatFindPrintf;
  readonly full: string;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly stats: Stats;
}

/** Reads fixture passwd and group files and rejects unexpected paths. */
const ownerReadFile = async (target: string): Promise<string> => {
  if (target === '/etc/passwd') {
    return await Promise.resolve(PASSWD_TEXT);
  }
  if (target === '/etc/group') {
    return await Promise.resolve(GROUP_TEXT);
  }
  throw new Error(`unexpected read: ${target}`);
};

/** Builds a printf match view from stats and display paths. */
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

/** Formats the expected ISO and epoch time directive output. */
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

/** Formats the expected stat directive output for one entry. */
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

/** Creates a printf formatter and context for one fixture entry. */
const contextFor = (
  fixture: Readonly<{ readonly root: string; readonly runtime: Ro<Runtime> }>,
  full: string,
  stats: Ro<Stats>,
): PrintfContext => ({
  format: new FormatFindPrintf(fixture.runtime),
  full,
  root: fixture.root,
  runtime: fixture.runtime,
  stats,
});

type FindArguments = Parameters<typeof findSupport.withFixture>;

type Fixture = Parameters<FindArguments[RunParameterPosition]>[FixtureParameterPosition];

type PrintfRun = (context: Ro<PrintfContext>) => void | Promise<void>;

type FixtureOptions = Parameters<typeof findSupport.withFixture>[OptionsParameterPosition];

type FixtureParameterPosition = 0;

type OptionsParameterPosition = 1;

type RunParameterPosition = 0;

type Prepared = Readonly<{ readonly full: string; readonly stats: Stats }>;

/** Creates an alpha file with fixed mode and returns its metadata. */
const prepareAlpha = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.mkdir('tree');
  const full: string = await fixture.write('tree/alpha.txt', 'alpha');
  await fixture.chmod('tree/alpha.txt', FILE_MODE);
  const stats: Stats = await fixture.lstat('tree/alpha.txt');
  return { full, stats };
};

/** Creates a symlink to alpha.txt and returns its metadata. */
const prepareLink = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.write('alpha.txt', 'alpha');
  await fixture.link('link', 'alpha.txt');
  const full: string = findSupport.path(fixture, 'link');

  const stats: Stats = await fixture.lstat('link');
  return { full, stats };
};

/** Runs a printf test callback against a prepared fixture entry. */
const withPrepared = async (
  prepare: (fixture: Fixture) => Promise<Prepared>,
  run: PrintfRun,
  options?: FixtureOptions,
): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const { full, stats } = await prepare(fixture);
    await run(contextFor(
      fixture,
      full,
      stats,
    ));
  }, options);
};

/** Runs a printf test callback against a prepared alpha file. */
const withAlpha = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareAlpha,
  run,
  options,
);

/** Runs a printf test callback against a prepared symlink. */
const withLink = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareLink,
  run,
  options,
);

/** Shared printf formatting fixtures and helpers for find tests. */
export const printfSupport = {
  ownerReadFile,
  statValues,
  timeValues,
  view,
  withAlpha,
  withLink,
};
