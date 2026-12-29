import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import { grepSupport } from '@support/tools/search/grep-support.js';
import { GrepTool } from '@/tools/search/grep-tool.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';

const MATCHED_FILE_PAIR_COUNT = 2;

it('walks directories recursively with include and exclude globs', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('dir/a.txt', 'hit\n');
    await fixture.write('dir/b.log', 'hit\n');
    await fixture.write('dir/.hidden.txt', 'hit\n');
    await fixture.write('dir/skip.txt', 'hit\n');
    await fixture.write('dir/sub/c.txt', 'hit\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      exclude: ['*hidden*', '*skip*'],
      include: ['*.txt'],
      paths: ['dir'],
      pattern: 'hit',
      recursive: true,
    });
    const text: string = grepSupport.text(result);
    expect(text).toContain('a.txt:hit');
    expect(text).toContain('c.txt:hit');
    expect(result.metadata).toEqual({ files: MATCHED_FILE_PAIR_COUNT, matched: true });
    expect(text).not.toContain('b.log');
    expect(text).not.toContain('hidden');
    expect(text).not.toContain('skip');
  });
});

it('rejects directory targets without recursive mode', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('dir/a.txt', 'hit\n');
    await expect(grepSupport.invoke(new GrepTool(), fixture, {
      path: 'dir',
      pattern: 'hit',
    })).rejects.toMatchObject({ code: 'not-file' });
  });
});

it('filters explicit files and handles empty glob lists', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('dir/b.log', 'hit\n');
    const tool = new GrepTool();
    const skipped = await grepSupport.invoke(tool, fixture, {
      include: ['*.txt'],
      path: 'dir/b.log',
      pattern: 'hit',
    });
    expect(grepSupport.text(skipped)).toBe('');
    expect(skipped.metadata).toEqual({ files: CollectionSizes.empty, matched: false });
    expect(skipped.exitCode).toBe(ExitCodes.failure);
    const kept = await grepSupport.invoke(tool, fixture, {
      exclude: [],
      include: [],
      path: 'dir/b.log',
      pattern: 'hit',
    });
    expect(grepSupport.text(kept)).toBe('hit\n');
    expect(kept.metadata).toEqual({ files: CollectionSizes.single, matched: true });
  });
});

it('suppresses and reports missing paths by noMessages', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    const tool = new GrepTool();
    const suppressed = await grepSupport.invoke(tool, fixture, {
      noMessages: true,
      path: 'missing.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(suppressed)).toBe('');
    expect(suppressed.metadata).toEqual({ files: CollectionSizes.empty, matched: false });
    expect(suppressed.exitCode).toBe(ExitCodes.failure);
    await expect(grepSupport.invoke(tool, fixture, {
      path: 'missing.txt',
      pattern: 'hit',
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('reports missing metadata entries as not-found', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\n');
    await expect(grepSupport.invoke(new GrepTool(), fixture, {
      path: 'main.txt',
      pattern: 'hit',
    })).rejects.toMatchObject({
      code: 'not-found',
      message: 'Not found: "main.txt"',
    });
  }, { runtimeOverrides: { lstat: errorSupport.failingFs('ENOENT', 'gone') } });
});

it('hides and surfaces file read failures by noMessages', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('dir/a.txt', 'hit\n');
    const tool = new GrepTool();
    const hidden = await grepSupport.invoke(tool, fixture, {
      noMessages: true,
      path: 'dir',
      pattern: 'hit',
    });
    expect(grepSupport.text(hidden)).toBe('');
    expect(hidden.metadata).toEqual({ files: CollectionSizes.single, matched: false });
    expect(hidden.exitCode).toBe(ExitCodes.failure);
    await expect(grepSupport.invoke(tool, fixture, {
      path: 'dir',
      pattern: 'hit',
    })).rejects.toMatchObject({ code: 'not-file' });
  }, {
    runtimeOverrides: {
      lstat: (): FileTypeStats => statViewSupport.statFor('file'),
    },
  });
});

it('authorizes every resolved file target', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\n');
    await grepSupport.invoke(new GrepTool(), fixture, {
      path: 'main.txt',
      pattern: 'hit',
    });
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    const entries = fixture.permission.requests.at(SequenceIndexes.first);
    expect(entries?.at(SequenceIndexes.first)?.boundary).toBe(fixture.root);
  });
});

it('reports binary matches and binary non-matches', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('bin.dat', '\u0000hit');
    const tool = new GrepTool();
    const matched = await grepSupport.invoke(tool, fixture, {
      path: 'bin.dat',
      pattern: 'hit',
    });
    expect(grepSupport.text(matched)).toBe('Binary file bin.dat matches\n');
    expect(matched.metadata).toEqual({ files: CollectionSizes.single, matched: true });
    const missed = await grepSupport.invoke(tool, fixture, {
      path: 'bin.dat',
      pattern: 'zzz',
    });
    expect(grepSupport.text(missed)).toBe('');
    expect(missed.metadata).toEqual({ files: CollectionSizes.single, matched: false });
    expect(missed.exitCode).toBe(ExitCodes.failure);
  });
});
