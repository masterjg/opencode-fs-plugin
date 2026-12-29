import * as path from 'node:path';
import { expect, it } from 'vitest';
import { copySupport } from '@support/fs/copy-support.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

it('copies directories, symlinks, and preserved metadata', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    await fixture.mkdir('src/sub');
    await fixture.write('src/sub/a', 'a');
    await fixture.symlink('src/link', 'sub/a');
    const dest: string = path.join(fixture.root, 'dest');
    const copied: number = await fixture.treeCopier.copyTree(source, dest, {
      concurrency: Digits.two,
      dereference: false,
      preserve: true,
      recursive: true,
    });
    expect(copied).toBe(Digits.four);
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
        concurrency: Digits.one,
        limiter: fixture.limiter,
        recursive: true,
      },
    );
    expect(copied).toBe(Digits.one);
  });
});

it('skips newer targets in update mode', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const newer: string = await fixture.write('newer', 'n');
    const future = new Date(fixture.runtime.now() + Values.thousand);
    await fixture.runtime.fs.utimes(
      newer,
      future,
      future,
    );
    let skipped: number = Digits.zero;
    const copied: number = await fixture.treeCopier.copyTree(source, newer, {
      concurrency: Digits.one,
      onSkip: (): void => {
        skipped += Digits.one;
      },
      update: true,
    });
    expect(copied).toBe(Digits.zero);
    expect(skipped).toBe(Digits.one);
    const quiet: number = await fixture.treeCopier.copyTree(source, newer, {
      concurrency: Digits.one,
      update: true,
    });
    expect(quiet).toBe(Digits.zero);
  });
});

it('copies over older targets and creates missing update targets', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 'newer');
    const existing: string = await fixture.write('existing', 'stale');
    const past = new Date(Digits.zero);
    await fixture.runtime.fs.utimes(
      existing,
      past,
      past,
    );
    const copied: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: Digits.one,
      update: true,
    });
    expect(copied).toBe(Digits.one);
    expect(await fixture.runtime.fs.readFile(existing, 'utf8')).toBe('newer');
    const missing: string = path.join(fixture.root, 'missing-target');
    const fresh: number = await fixture.treeCopier.copyTree(source, missing, {
      concurrency: Digits.one,
      update: true,
    });
    expect(fresh).toBe(Digits.one);
  });
});

it('copies missing no-clobber targets and skips existing ones', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 'incoming');
    const existing: string = path.join(fixture.root, 'existing');
    await fixture.write('existing', 'original');
    const fresh: string = path.join(fixture.root, 'fresh');
    const copied: number = await fixture.treeCopier.copyTree(source, fresh, {
      concurrency: Digits.one,
      noClobber: true,
    });
    expect(copied).toBe(Digits.one);
    const skip = copySupport.counter();
    const skippedCount: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: Digits.one,
      noClobber: true,
      onSkip: skip.onSkip,
    });
    expect(skippedCount).toBe(Digits.zero);
    expect(skip.count()).toBe(Digits.one);
    const quiet: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: Digits.one,
      noClobber: true,
    });
    expect(quiet).toBe(Digits.zero);
  });
});

it('rejects non-recursive directories and aborted copies', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    await fixture.write('src/a', 'a');
    await expect(fixture.treeCopier.copyTree(source, path.join(fixture.root, 'copy'), {
      concurrency: Digits.one,
    })).rejects.toMatchObject({ code: 'not-file' });
    await expect(fixture.treeCopier.copyTree(
      path.join(source, 'a'),
      path.join(fixture.root, 'copy'),
      { concurrency: Digits.one, signal: AbortSignal.abort() },
    )).rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('maps missing copy sources to not-found errors', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    await expect(fixture.treeCopier.copyTree(
      path.join(fixture.root, 'missing'),
      path.join(fixture.root, 'dest'),
      { concurrency: Digits.one },
    )).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('replaces existing symlink destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('src-link', 'target');
    const existing: string = await fixture.symlink('existing', 'old');
    const copied: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: Digits.one,
      dereference: false,
    });
    expect(copied).toBe(Digits.one);
    expect(await fixture.runtime.fs.readlink(existing)).toBe('target');
  });
});

it('skips existing symlink destinations under no-clobber', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('source-link', 'target');
    const existing: string = await fixture.symlink('existing-link', 'old');
    const quiet: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: Digits.one,
      dereference: false,
      noClobber: true,
    });
    expect(quiet).toBe(Digits.zero);
    const skip = copySupport.counter();
    const options = {
      concurrency: Digits.one,
      dereference: false,
      noClobber: true,
      onSkip: skip.onSkip,
    };
    const skippedCount: number = await fixture.treeCopier.copyTree(
      source,
      existing,
      options,
    );
    expect(skippedCount).toEqual(Digits.zero);
    expect(skip.count()).toBe(Digits.one);
  });
});
