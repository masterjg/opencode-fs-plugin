import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import { Walker as DuWalker } from '@/tools/filesystem/inspect/du/walker.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

const BLOCK_BYTES = 512;

const SINGLE_WALK_CONCURRENCY = 1;

const REPEATED_HARDLINK_BYTES = 0;

const WALK_ENTRY_COUNT = 3;

/**
 * Data prepared for DuWalker walk tests.
 */
interface DuWalkerFixture {
  readonly dirStats: Stats;
  readonly fileStats: Stats;
  readonly otherStats: Stats;
  readonly root: string;
  readonly rootDev: number;
  readonly walker: DuWalker;
}

/**
 * Builds a DuWalker whose tree walk returns the supplied entries.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const makeWalker = (entries: readonly Ro<WalkEntry>[]): DuWalker => new DuWalker(
  {
    /**
     * Implements the configured callback.
     *
     * @returns The resulting value.
     */
    walkAll: async (): Promise<readonly Ro<WalkEntry>[]> => await Promise.resolve(entries),
  },
  new NumericStatConverter(),
);

/**
 * Converts named stats into walk entries.
 *
 * @param raw The raw input.
 * @returns The resulting value.
 */
const walkEntries = (
  raw: readonly (readonly [string, Ro<Stats>])[],
): WalkEntry[] => raw.map(([name, stats]: readonly [string, Ro<Stats>]): WalkEntry => ({
  name,
  path: name,
  stats,
}));

/**
 * Walks the DuWalker fixture with one walker request.
 *
 * @param data The data input.
 * @param options The options input.
 * @returns The resulting value.
 */
const walk = async (
  data: Ro<DuWalkerFixture>,
  options: DuOptions,
): ReturnType<DuWalker['walk']> => {
  const seen: Set<string> = new Set();
  return await data.walker.walk({
    concurrency: SINGLE_WALK_CONCURRENCY,
    options,
    root: data.root,
    rootDev: data.rootDev,
    seen,
    signal: new AbortController().signal,
  });
};

/**
 * Builds a fixture tree and DuWalker with three real-stat entries.
 *
 * @param run The run input.
 */
const withWalkerEntries = async (
  run: (fixture: Ro<DuWalkerFixture>) => Promise<void>,
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.mkdir('dir');
    const fileStats: Stats = await fixture.runtime.fs.lstat(path.join(fixture.root, 'file.txt'));
    const dirStats: Stats = await fixture.runtime.fs.lstat(path.join(fixture.root, 'dir'));
    const otherStats: Stats = await fixture.runtime.fs.lstat('/proc/version');
    const entries: WalkEntry[] = walkEntries([
      ['dir', dirStats],
      ['file.txt', fileStats],
      ['other', otherStats],
    ]);
    const walker = makeWalker(entries);
    const numbers = new NumericStatConverter();
    await run({
      dirStats,
      fileStats,
      otherStats,
      root: fixture.root,
      rootDev: numbers.toNumber(fileStats.dev),
      walker,
    });
  });
};

it('computes usage with hard-link deduplication', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.write('single.txt', 'x');
    await fixture.runtime.fs.link(
      path.join(fixture.root, 'file.txt'),
      path.join(fixture.root, 'hard.txt'),
    );
    const hard = await fixture.runtime.fs.lstat(path.join(fixture.root, 'file.txt'));
    const single = await fixture.runtime.fs.lstat(path.join(fixture.root, 'single.txt'));
    const dir = await fixture.runtime.fs.stat(fixture.root);
    const walker = new DuWalker(
      {
        /**
         * Implements the configured callback.
         *
         * @returns The resulting value.
         */
        walkAll: async (): Promise<readonly WalkEntry[]> => await Promise.resolve([]),
      },
      new NumericStatConverter(),
    );
    const seen: Set<string> = new Set();
    expect(walker.usage(dir, seen)).toBe(dir.blocks * BLOCK_BYTES);
    expect(walker.usage(single, seen)).toBe(single.blocks * BLOCK_BYTES);
    expect(walker.usage(hard, seen)).toBe(hard.blocks * BLOCK_BYTES);
    expect(walker.usage(hard, seen)).toBe(REPEATED_HARDLINK_BYTES);
  });
});

it('walks entries with device filtering and directory selection', async (): Promise<void> => {
  await withWalkerEntries(async (data): Promise<void> => {
    const options: DuOptions = {
      all: false,
      follow: false,
      human: false,
      oneFileSystem: true,
      summarize: false,
      total: false,
    };
    const result = await walk(data, options);
    expect(result.local.map((entry: DuEntry): string => entry.path)).toEqual(['dir']);
    expect(result.total).toBe(
      (data.dirStats.blocks + data.fileStats.blocks) * BLOCK_BYTES,
    );
  });
});

it('reports all rows across devices when all is enabled', async (): Promise<void> => {
  await withWalkerEntries(async (data): Promise<void> => {
    const options: DuOptions = {
      all: true,
      follow: false,
      human: false,
      oneFileSystem: false,
      summarize: false,
      total: false,
    };
    const walked = await walk(data, options);
    expect(walked.local).toHaveLength(WALK_ENTRY_COUNT);
    expect(walked.total).toBe(
      (data.dirStats.blocks + data.fileStats.blocks + data.otherStats.blocks) * BLOCK_BYTES,
    );
  });
});
