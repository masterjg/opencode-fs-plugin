import { expect, it } from 'vitest';
import { copySupport } from '@support/fs/copy-support.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';

it('detects link copies and rejects symlink destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('file', 'x');
    const stats = await fixture.runtime.fs.lstat(file);
    const link: string = await fixture.symlink('link', file);
    const linkStats = await fixture.runtime.fs.lstat(link);
    expect(fixture.policy.isLinkCopy(linkStats, { concurrency: Digits.one })).toBe(false);
    expect(fixture.policy.isLinkCopy(linkStats, {
      concurrency: Digits.one,
      dereference: false,
    })).toBe(true);
    expect(fixture.policy.isLinkCopy(stats, {
      concurrency: Digits.one,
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
      { value: stats.dev + Digits.one },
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
    let skipped: number = Digits.zero;
    expect(fixture.policy.skipNoClobber({ concurrency: Digits.one }, stats)).toBe(false);
    expect(fixture.policy.skipNoClobber({
      concurrency: Digits.one,
      noClobber: true,
    }, NO_VALUE)).toBe(false);
    expect(fixture.policy.skipNoClobber({
      concurrency: Digits.one,
      noClobber: true,
      onSkip: (): void => {
        skipped += Digits.one;
      },
    }, stats)).toBe(true);
    expect(skipped).toBe(Digits.one);
    expect(fixture.policy.skipNoClobber({
      concurrency: Digits.one,
      noClobber: true,
    }, stats)).toBe(true);
  });
});
