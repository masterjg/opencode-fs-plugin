import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { copySupport } from '@support/fs/copy-support.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { RecordingCounts } from '@support/recording-counts.js';

const ALTERNATE_DEVICE_OFFSET = 1;

it('detects link copies and rejects symlink destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('file', 'x');
    const stats = await fixture.runtime.fs.lstat(file);
    const link: string = await fixture.symlink('link', file);
    const linkStats = await fixture.runtime.fs.lstat(link);
    expect(fixture.policy.isLinkCopy(linkStats, { concurrency: ConcurrencyLimits.sequential })).toBe(false);
    expect(fixture.policy.isLinkCopy(linkStats, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
    })).toBe(true);
    expect(fixture.policy.isLinkCopy(stats, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
    })).toBe(false);
    fixture.policy.assertNotSymlink(file, NO_VALUE);
    fixture.policy.assertNotSymlink(file, stats);
    expect(() => {
      fixture.policy.assertNotSymlink(link, linkStats);
    }).toThrow();
  });
});

it('accepts distinct file identities', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('file', 'x');
    const stats = await fixture.runtime.fs.stat(file);
    const other: string = await fixture.write('other', 'y');
    const otherStats = await fixture.runtime.fs.lstat(other);
    fixture.policy.assertDistinctFiles(
      file,
      stats,
      NO_VALUE,
    );
    fixture.policy.assertDistinctFiles(
      file,
      stats,
      otherStats,
    );
    Object.defineProperty(
      otherStats,
      'dev',
      { value: stats.dev + ALTERNATE_DEVICE_OFFSET },
    );
    fixture.policy.assertDistinctFiles(
      file,
      stats,
      otherStats,
    );
  });
});

it('rejects copying onto the same file identity', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('file', 'x');
    const stats = await fixture.runtime.fs.lstat(file);
    expect(() => {
      fixture.policy.assertDistinctFiles(
        file,
        stats,
        stats,
      );
    }).toThrow();
  });
});

it('evaluates no-clobber skip decisions and callbacks', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('file', 'x');
    const stats = await fixture.runtime.fs.lstat(file);
    let skipped: number = RecordingCounts.initial;
    expect(fixture.policy.skipNoClobber({ concurrency: ConcurrencyLimits.sequential }, stats)).toBe(false);
    expect(fixture.policy.skipNoClobber({
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    }, NO_VALUE)).toBe(false);
    expect(fixture.policy.skipNoClobber({
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
      onSkip: (): void => {
        skipped += RecordingCounts.perEvent;
      },
    }, stats)).toBe(true);
    expect(skipped).toBe(CollectionSizes.single);
    expect(fixture.policy.skipNoClobber({
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    }, stats)).toBe(true);
  });
});
