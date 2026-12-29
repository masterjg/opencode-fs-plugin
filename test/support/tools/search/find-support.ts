import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { expect } from 'vitest';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { FindTool } from '@/tools/search/find-tool.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

type FindArguments = Parameters<typeof writeFixtureSupport.withWriteFixture>;

type FindFixture = Parameters<FindArguments[RunParameterPosition]>[FixtureParameterPosition];

type FindFixtureOptions = Exclude<FindArguments[OptionsParameterPosition], undefined>;

type FixtureParameterPosition = 0;

type OptionsParameterPosition = 1;

type RunParameterPosition = 0;

/** Sets both access and modification times on one fixture file. */
const setTime = async (
  fixture: Readonly<{
    readonly utimes: (
      relative: string,
      atime: Ro<Date>,
      mtime: Ro<Date>,
    ) => Promise<void>;
  }>,
  options: Readonly<{ readonly date: Ro<Date>; readonly relative: string }>,
): Promise<void> => await fixture.utimes(
  options.relative,
  options.date,
  options.date,
);

/** Invokes the find tool through the fixture run context. */
const invoke = async function invoke(fixture: FindFixture, input: Ro<FindInput>): Promise<ToolResult> {
  return await toolInvoker.invoke(
    new FindTool(),
    fixture,
    input,
  );
};

/** Splits non-empty output lines. */
const lines = function lines(result: Ro<ToolResult>): string[] {
  const output: string = result.stdout.toString('utf8').trim();
  if (output === '') {
    return [];
  }
  return output.split('\n').filter((line: string): boolean => line.length > CollectionSizes.empty);
};

/** Joins a fixture root and relative path. */
const pathOf = (
  fixture: Readonly<{ readonly root: string }>,
  relative: string,
): string => path.join(fixture.root, relative);

/** Asserts that a find invocation rejects with the expected error code. */
const rejectsCode = async function rejectsCode(
  fixture: FindFixture,
  input: Ro<FindInput>,
  code: string,
): Promise<void> {
  await expect(invoke(fixture, input)).rejects.toMatchObject({ code });
};

/** Asserts that a find invocation rejects as invalid input. */
const rejectsInvalid = async function rejectsInvalid(
  fixture: FindFixture,
  input: Ro<FindInput>,
): Promise<void> {
  await rejectsCode(
    fixture,
    input,
    'invalid',
  );
};

/** Seeds the standard find tree with files, directories, hard link, and symlink. */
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

/** Runs a find fixture callback with standard write fixtures and options. */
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

/** Runs a find fixture callback with the standard seeded tree. */
const withSeededFixture = async function withSeededFixture(
  run: (fixture: FindFixture) => void | Promise<void>,
  options?: FindFixtureOptions,
): Promise<void> {
  await withFixture(async (fixture): Promise<void> => {
    await seedTree(fixture);
    await run(fixture);
  }, options);
};

/** Runs one callback against isolated fixtures for every options set. */
const eachFixture = async (
  cases: readonly FindFixtureOptions[],
  run: (fixture: FindFixture) => void | Promise<void>,
): Promise<void> => {
  await Promise.all(cases.map(async (options: FindFixtureOptions): Promise<void> => {
    await writeFixtureSupport.withWriteFixture(run, options);
  }));
};

/** Seeds alpha.txt and returns its lstat result. */
const alphaStats = async function alphaStats(
  fixture: FindFixture,
  content: string = 'alpha',
): Promise<Stats> {
  await fixture.write('alpha.txt', content);
  return await fixture.lstat('alpha.txt');
};

/** Runs a callback after seeding alpha.txt and reading its stats. */
const withAlphaStats = async (
  run: (stats: Ro<Stats>) => Promise<void> | void,
): Promise<void> => {
  await withFixture(async (fixture): Promise<void> => {
    await run(await alphaStats(fixture));
  });
};

/** Seeds alpha.txt with its filesystem type matcher. */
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

/** Shared find tool fixture helpers. */
export const findSupport = {
  alphaStats,
  eachFixture,
  filesystemProbe,
  invoke,
  lines,
  path: pathOf,
  rejectsCode,
  rejectsInvalid,
  seedTree,
  setTime,
  text: toolInvoker.text,
  withAlphaStats,
  withFixture,
  withSeededFixture,
};
