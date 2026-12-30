import { support as findSupport } from '@support/tools/search/find/support.js';
import { FormatFindPrintf } from '@/tools/search/find/expressions/format-find-printf.js';
import { printfFormat } from '@support/tools/search/printf-format.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';

const FILE_MODE = 0o644;

interface PrintfContext {
  readonly format: FormatFindPrintf;
  readonly full: string;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly stats: Stats;
}

type FindArguments = Parameters<typeof findSupport.withFixture>;

type Fixture = Parameters<FindArguments[RunParameterPosition]>[FixtureParameterPosition];

type PrintfRun = (context: Ro<PrintfContext>) => void | Promise<void>;

type FixtureOptions = Parameters<typeof findSupport.withFixture>[OptionsParameterPosition];

type FixtureParameterPosition = 0;

type OptionsParameterPosition = 1;

type RunParameterPosition = 0;

type Prepared = Readonly<{ readonly full: string; readonly stats: Stats }>;

/**
 * Creates a printf formatter and context for one fixture entry.
 *
 * @param fixture The fixture input.
 * @param full The full input.
 * @param stats The stats input.
 * @returns The resulting value.
 */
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

/**
 * Creates an alpha file with fixed mode and returns its metadata.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const prepareAlpha = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.mkdir('tree');
  const full: string = await fixture.write('tree/alpha.txt', 'alpha');
  await fixture.chmod('tree/alpha.txt', FILE_MODE);
  const stats: Stats = await fixture.lstat('tree/alpha.txt');
  return { full, stats };
};

/**
 * Creates a symlink to alpha.txt and returns its metadata.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const prepareLink = async (fixture: Fixture): Promise<Prepared> => {
  await fixture.write('alpha.txt', 'alpha');
  await fixture.link('link', 'alpha.txt');
  const full: string = findSupport.path(fixture, 'link');
  const stats: Stats = await fixture.lstat('link');
  return { full, stats };
};

/**
 * Runs a printf test callback against a prepared fixture entry.
 *
 * @param prepare The prepare input.
 * @param run The run input.
 * @param options The options input.
 */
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

/**
 * Runs a printf test callback against a prepared alpha file.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withAlpha = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareAlpha,
  run,
  options,
);

/**
 * Runs a printf test callback against a prepared symlink.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withLink = async (run: PrintfRun, options?: FixtureOptions): Promise<void> => await withPrepared(
  prepareLink,
  run,
  options,
);

/**
 * Shared printf formatting fixtures and helpers for find tests.
 */
export const printfSupport = {
  ownerReadFile: printfFormat.ownerReadFile,
  statValues: printfFormat.statValues,
  timeValues: printfFormat.timeValues,
  view: printfFormat.view,
  withAlpha,
  withLink,
};
