import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { copySupport } from '@support/fs/copy-support.js';
import { RecordingCounts } from '@support/recording-counts.js';
import { TimeUnits } from '@/core/support/time-units.js';

const EPOCH_DATE_MS = 0;
const EXPECTED_COPIED_ENTRIES = 4;

it('copies directories, symlinks, and preserved metadata', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    await fixture.mkdir('src/sub');
    await fixture.write('src/sub/a', 'a');
    await fixture.symlink('src/link', 'sub/a');
    const dest: string = path.join(fixture.root, 'dest');
    const copied: number = await fixture.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.pair,
      dereference: false,
      preserve: true,
      recursive: true,
    });
    expect(copied).toBe(EXPECTED_COPIED_ENTRIES);
    expect(await fixture.runtime.fs.readFile(path.join(dest, 'sub/a'), 'utf8')).toBe('a');
    const linkStats = await fixture.runtime.fs.lstat(path.join(dest, 'link'));
    expect(linkStats.isSymbolicLink()).toBe(true);
  });
});

it('copies empty directories and allows an explicit limiter', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('empty');
    const copied: number = await fixture.treeCopier.copyTree(
      source,
      path.join(fixture.root, 'dest'),
      {
        concurrency: ConcurrencyLimits.sequential,
        limiter: fixture.limiter,
        recursive: true,
      },
    );
    expect(copied).toBe(CollectionSizes.single);
  });
});

it('skips newer targets in update mode', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const newer: string = await fixture.write('newer', 'n');
    const future = new Date(fixture.runtime.now() + TimeUnits.millisecondsPerSecond);
    await fixture.runtime.fs.utimes(
      newer,
      future,
      future,
    );
    let skipped: number = RecordingCounts.initial;
    const copied: number = await fixture.treeCopier.copyTree(source, newer, {
      concurrency: ConcurrencyLimits.sequential,
      onSkip: (): void => {
        skipped += RecordingCounts.perEvent;
      },
      update: true,
    });
    expect(copied).toBe(CollectionSizes.empty);
    expect(skipped).toBe(CollectionSizes.single);
    const quiet: number = await fixture.treeCopier.copyTree(source, newer, {
      concurrency: ConcurrencyLimits.sequential,
      update: true,
    });
    expect(quiet).toBe(CollectionSizes.empty);
  });
});

it('copies over older targets and creates missing update targets', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 'newer');
    const existing: string = await fixture.write('existing', 'stale');
    const past = new Date(EPOCH_DATE_MS);
    await fixture.runtime.fs.utimes(
      existing,
      past,
      past,
    );
    const copied: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      update: true,
    });
    expect(copied).toBe(CollectionSizes.single);
    expect(await fixture.runtime.fs.readFile(existing, 'utf8')).toBe('newer');
    const missing: string = path.join(fixture.root, 'missing-target');
    const fresh: number = await fixture.treeCopier.copyTree(source, missing, {
      concurrency: ConcurrencyLimits.sequential,
      update: true,
    });
    expect(fresh).toBe(CollectionSizes.single);
  });
});

it('copies missing no-clobber targets and skips existing ones', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 'incoming');
    const existing: string = path.join(fixture.root, 'existing');
    await fixture.write('existing', 'original');
    const fresh: string = path.join(fixture.root, 'fresh');
    const copied: number = await fixture.treeCopier.copyTree(source, fresh, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    });
    expect(copied).toBe(CollectionSizes.single);
    const skip = copySupport.counter();
    const skippedCount: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
      onSkip: skip.onSkip,
    });
    expect(skippedCount).toBe(CollectionSizes.empty);
    expect(skip.count()).toBe(CollectionSizes.single);
    const quiet: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    });
    expect(quiet).toBe(CollectionSizes.empty);
  });
});

it('rejects non-recursive directories and aborted copies', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    await fixture.write('src/a', 'a');
    await expect(fixture.treeCopier.copyTree(source, path.join(fixture.root, 'copy'), {
      concurrency: ConcurrencyLimits.sequential,
    })).rejects.toMatchObject({ code: 'not-file' });
    await expect(fixture.treeCopier.copyTree(
      path.join(source, 'a'),
      path.join(fixture.root, 'copy'),
      { concurrency: ConcurrencyLimits.sequential, signal: AbortSignal.abort() },
    )).rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('maps missing copy sources to not-found errors', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    await expect(fixture.treeCopier.copyTree(
      path.join(fixture.root, 'missing'),
      path.join(fixture.root, 'dest'),
      { concurrency: ConcurrencyLimits.sequential },
    )).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('replaces existing symlink destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('src-link', 'target');
    const existing: string = await fixture.symlink('existing', 'old');
    const copied: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
    });
    expect(copied).toBe(CollectionSizes.single);
    expect(await fixture.runtime.fs.readlink(existing)).toBe('target');
  });
});

it('skips existing symlink destinations under no-clobber', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('source-link', 'target');
    const existing: string = await fixture.symlink('existing-link', 'old');
    const quiet: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
      noClobber: true,
    });
    expect(quiet).toBe(CollectionSizes.empty);
    const skip = copySupport.counter();
    const options = {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
      noClobber: true,
      onSkip: skip.onSkip,
    };
    const skippedCount: number = await fixture.treeCopier.copyTree(
      source,
      existing,
      options,
    );
    expect(skippedCount).toEqual(CollectionSizes.empty);
    expect(skip.count()).toBe(CollectionSizes.single);
  });
});
