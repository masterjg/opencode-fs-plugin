import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import { Walker as DuWalker } from '@/tools/filesystem/inspect/du/walker.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import { THREE } from '@/core/support/numbers/digits/three.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const BLOCK_BYTES = 512;

/** Data prepared for DuWalker walk tests. */
interface DuWalkerFixture {
  readonly dirStats: Stats;
  readonly fileStats: Stats;
  readonly otherStats: Stats;
  readonly root: string;
  readonly rootDev: number;
  readonly walker: DuWalker;
}

/** Builds a DuWalker whose tree walk returns the supplied entries. */
const makeWalker = (entries: readonly Ro<WalkEntry>[]): DuWalker => new DuWalker(
  { walkAll: async (): Promise<readonly Ro<WalkEntry>[]> => await Promise.resolve(entries) },
  new NumericStatConverter(),
);

/** Converts named stats into walk entries. */
const walkEntries = (
  raw: readonly (readonly [string, Ro<Stats>])[],
): WalkEntry[] => raw.map(([name, stats]: readonly [string, Ro<Stats>]): WalkEntry => ({
  name,
  path: name,
  stats,
}));

/** Builds a fixture tree and DuWalker with three real-stat entries. */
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
      { walkAll: async (): Promise<readonly WalkEntry[]> => await Promise.resolve([]) },
      new NumericStatConverter(),
    );
    const seen: Set<string> = new Set();
    expect(walker.usage(dir, seen)).toBe(dir.blocks * BLOCK_BYTES);
    expect(walker.usage(single, seen)).toBe(single.blocks * BLOCK_BYTES);
    expect(walker.usage(hard, seen)).toBe(hard.blocks * BLOCK_BYTES);
    expect(walker.usage(hard, seen)).toBe(ZERO);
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
    const seen: Set<string> = new Set();
    const result = await data.walker.walk({
      concurrency: ONE,
      options,
      root: data.root,
      rootDev: data.rootDev,
      seen,
      signal: new AbortController().signal,
    });
    expect(result.local.map((entry: DuEntry): string => entry.path)).toEqual(['dir']);
    expect(result.total).toBe(
      (data.dirStats.blocks + data.fileStats.blocks) * BLOCK_BYTES,
    );
  });
});

it('reports all rows across devices when all is enabled', async (): Promise<void> => {
  await withWalkerEntries(async (data): Promise<void> => {
    const visited: Set<string> = new Set();
    const options: DuOptions = {
      all: true,
      follow: false,
      human: false,
      oneFileSystem: false,
      summarize: false,
      total: false,
    };
    const walked = await data.walker.walk({
      concurrency: ONE,
      options,
      root: data.root,
      rootDev: data.rootDev,
      seen: visited,
      signal: new AbortController().signal,
    });
    expect(walked.local).toHaveLength(THREE);
    expect(walked.total).toBe(
      (data.dirStats.blocks + data.fileStats.blocks + data.otherStats.blocks) * BLOCK_BYTES,
    );
  });
});
