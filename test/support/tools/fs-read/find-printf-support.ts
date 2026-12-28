import { BuildFindPatterns } from '@/tools/find/build-find-patterns.js';
import type { FindMatchView } from '@/tools/find/find-match-view.js';
import { findSupport } from './find-support.js';
import { FormatFindPrintf } from '@/tools/find/format-find-printf.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FILE_MODE = 0o644;
const PASSWD_USER = 'tester';
const PASSWD_GROUP = 'testers';
const USER_ID = process.getuid?.() ?? ZERO;
const GROUP_ID = process.getgid?.() ?? ZERO;
const PASSWD_TEXT = `${PASSWD_USER}:x:${String(USER_ID)}:${String(GROUP_ID)}::/home/tester:/bin/sh\n`;
const GROUP_TEXT = `${PASSWD_GROUP}:x:${String(GROUP_ID)}:\n`;

interface PrintfContext {
  readonly format: FormatFindPrintf;
  readonly full: string;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly stats: Stats;
}

const ownerReadFile = async (target: string): Promise<string> => {
  if (target === '/etc/passwd') {
    return await Promise.resolve(PASSWD_TEXT);
  }
  if (target === '/etc/group') {
    return await Promise.resolve(GROUP_TEXT);
  }
  throw new Error(`unexpected read: ${target}`);
};

const view = (
  stats: Ro<Stats>,
  display: string,
  full: string,
  root: string,
): FindMatchView => ({
  depth: ONE,
  display,
  full,
  input: {},
  patterns: new BuildFindPatterns().build({}),
  root,
  stats,
});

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
  ].map((value: number): string => String(Math.floor(value / THOUSAND)));
  return [
    ...iso,
    ...iso,
    ...epochs,
  ].join('|');
};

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
  String(Math.ceil(stats.blocks / TWO)),
  String(stats.dev),
  fstype,
].join('|');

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

type Fixture = Parameters<FindArguments[typeof ZERO]>[typeof ZERO];

type PrintfRun = (context: Ro<PrintfContext>) => void | Promise<void>;

type FixtureOptions = Parameters<typeof findSupport.withFixture>[typeof ONE];

type Prepared = Readonly<{ readonly full: string; readonly stats: Stats }>;

const prepareAlpha = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.mkdir('tree');
  const full: string = await fixture.write('tree/alpha.txt', 'alpha');
  await fixture.chmod('tree/alpha.txt', FILE_MODE);
  const stats: Stats = await fixture.lstat('tree/alpha.txt');
  return { full, stats };
};

const prepareLink = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.write('alpha.txt', 'alpha');
  await fixture.link('link', 'alpha.txt');
  const full: string = findSupport.path(fixture, 'link');
  const stats: Stats = await fixture.lstat('link');
  return { full, stats };
};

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

const withAlpha = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareAlpha,
  run,
  options,
);

const withLink = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareLink,
  run,
  options,
);

/** Shared printf formatting fixtures and helpers for find tests. */
export const findPrintfSupport = {
  ownerReadFile,
  statValues,
  timeValues,
  view,
  withAlpha,
  withLink,
};
