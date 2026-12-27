import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { DuEntry } from '@/tools/du/du-entry.js';
import type { DuOptions } from '@/tools/du/du-options.js';
import { DuWalker } from '@/tools/du/walk-du.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import { THREE } from '@/core/support/numbers/three.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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

/** Builds a fixture tree and DuWalker with three real-stat entries. */
const withWalkerEntries = async (
  run: (fixture: Ro<DuWalkerFixture>) => Promise<void>,
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.mkdir('dir');
    const fileStats = await fixture.runtime.fs.lstat(path.join(fixture.root, 'file.txt'));
    const dirStats = await fixture.runtime.fs.lstat(path.join(fixture.root, 'dir'));
    const otherStats = await fixture.runtime.fs.lstat('/proc/version');
    const entries: WalkEntry[] = [
      { name: 'dir', path: 'dir', stats: dirStats },
      { name: 'file.txt', path: 'file.txt', stats: fileStats },
      { name: 'other', path: 'other', stats: otherStats },
    ];
    const numbers = new NumericStatConverter();
    const walker = new DuWalker(
      { walkAll: (): Promise<readonly WalkEntry[]> => Promise.resolve(entries) },
      numbers,
    );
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
      { walkAll: (): Promise<readonly WalkEntry[]> => Promise.resolve([]) },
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
    const options: DuOptions = {
      all: true,
      follow: false,
      human: false,
      oneFileSystem: false,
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
    expect(result.local).toHaveLength(THREE);
    expect(result.total).toBe(
      (data.dirStats.blocks + data.fileStats.blocks + data.otherStats.blocks) * BLOCK_BYTES,
    );
  });
});
