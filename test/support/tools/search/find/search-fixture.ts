import * as path from 'node:path';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';
import type { WriteFixtureOptions } from '@support/tools/filesystem/write/write-fixture-options.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

type FindFixture = Ro<WriteFixture>;

type FindFixtureOptions = Ro<WriteFixtureOptions>;

/**
 * Seeds the standard find tree with files, directories, hard link, and symlink.
 *
 * @param fixture The fixture input.
 */
const seedTree = async function seedTree(fixture: FindFixture): Promise<void> {
  await fixture.mkdir('tree/sub/empty-dir');
  await fixture.write('tree/a.txt', 'alpha');
  await fixture.write('tree/b.log', 'beta!');
  await fixture.write('tree/empty.txt', '');
  await fixture.write('tree/sub/c.txt', 'c');
  await fixture.write('tree/.hidden.txt', 'h');
  await fixture.link('tree/link', 'a.txt');
  const source: string = path.join(
    fixture.root,
    'tree',
    'a.txt',
  );
  await fixture.runtime.fs.link(source, path.join(
    fixture.root,
    'tree',
    'hard',
  ));
};

/**
 * Runs a find fixture callback with standard write fixtures and options.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withFixture = async function withFixture(
  run: (fixture: FindFixture) => void | Promise<void>,
  options?: FindFixtureOptions,
): Promise<void> {
  if (typeof options === 'undefined') {
    await writeFixtureSupport.withWriteFixture(run);
    return;
  }
  await writeFixtureSupport.withWriteFixture(run, options);
};

/**
 * Runs a find fixture callback with the standard seeded tree.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withSeededFixture = async function withSeededFixture(
  run: (fixture: FindFixture) => void | Promise<void>,
  options?: FindFixtureOptions,
): Promise<void> {
  await withFixture(async (fixture): Promise<void> => {
    await seedTree(fixture);
    await run(fixture);
  }, options);
};

/**
 * Runs one callback against isolated fixtures for every options set.
 *
 * @param cases The cases input.
 * @param run The run input.
 */
const eachFixture = async (
  cases: readonly FindFixtureOptions[],
  run: (fixture: FindFixture) => void | Promise<void>,
): Promise<void> => {
  await Promise.all(cases.map(async (options: FindFixtureOptions): Promise<void> => {
    await writeFixtureSupport.withWriteFixture(run, options);
  }));
};

/**
 * Seeds alpha.txt and returns its lstat result.
 *
 * @param fixture The fixture input.
 * @param content The content input.
 * @returns The resulting value.
 */
const alphaStats = async function alphaStats(
  fixture: FindFixture,
  content: string = 'alpha',
): Promise<Stats> {
  await fixture.write('alpha.txt', content);
  return await fixture.lstat('alpha.txt');
};

/**
 * Runs a callback after seeding alpha.txt and reading its stats.
 *
 * @param run The run input.
 */
const withAlphaStats = async (
  run: (stats: Ro<Stats>) => Promise<void> | void,
): Promise<void> => {
  await withFixture(async (fixture): Promise<void> => {
    await run(await alphaStats(fixture));
  });
};

/**
 * Seeds alpha.txt with its filesystem type matcher.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const filesystemProbe = async function filesystemProbe(
  fixture: FindFixture,
): Promise<{
  readonly stats: Stats;
  readonly type: MatchFindType;
  readonly value: string;
}> {
  const stats: Stats = await alphaStats(fixture, 'x');
  const type = new MatchFindType(fixture.runtime);
  const value: string = await type.filesystemType('alpha', stats.dev);
  return {
    stats,
    type,
    value,
  };
};

/**
 * Shared find tool fixture helpers.
 */
export const searchFixture = {
  alphaStats,
  eachFixture,
  filesystemProbe,
  seedTree,
  withAlphaStats,
  withFixture,
  withSeededFixture,
};
