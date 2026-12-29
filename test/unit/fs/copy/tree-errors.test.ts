import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { copySupport } from '@support/fs/copy-support.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';

const LONG_DESTINATION_LENGTH = 300;

it('rejects writing through symlink destinations and onto the same file', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const link: string = await fixture.symlink('dest-link', 'missing-target');
    await expect(fixture.treeCopier.copyTree(source, link, {
      concurrency: ConcurrencyLimits.sequential,
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.treeCopier.copyTree(source, source, {
      concurrency: ConcurrencyLimits.sequential,
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('maps symlink loop destinations to access errors', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const loop: string = await fixture.symlink('loop', 'loop');
    await expect(fixture.treeCopier.copyTree(source, path.join(loop, 'x'), {
      concurrency: ConcurrencyLimits.sequential,
    })).rejects.toMatchObject({ code: 'access' });
    await expect(fixture.treeCopier.copyTree(source, path.join(loop, 'x'), {
      concurrency: ConcurrencyLimits.sequential,
      update: true,
    })).rejects.toMatchObject({ code: 'access' });
  });
});

it('maps long symlink destination failures to io errors', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('source', 'target');
    const dest: string = path.join(fixture.root, 'x'.repeat(LONG_DESTINATION_LENGTH));
    await expect(fixture.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
    })).rejects.toMatchObject({ code: 'io' });
  });
});

it('reports existing blockers when creating directory destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    await fixture.write('src/a', 'a');
    const blocker: string = await fixture.write('blocker', 'x');
    await expect(fixture.treeCopier.copyTree(source, blocker, {
      concurrency: ConcurrencyLimits.sequential,
      recursive: true,
    })).rejects.toMatchObject({ code: 'exists' });
  });
});

it('rejects directory copies onto symbolic link destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.mkdir('src');
    const target: string = await fixture.mkdir('target');
    const link: string = await fixture.symlink('dest-link', target);
    await expect(fixture.treeCopier.copyTree(source, link, {
      concurrency: ConcurrencyLimits.sequential,
      recursive: true,
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects non-regular file jobs as unsupported', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const directory: string = await fixture.mkdir('folder');
    const stats = await fixture.runtime.fs.lstat(directory);
    await expect(fixture.fileCopier.copyFile({
      dest: path.join(fixture.root, 'dest'),
      limit: fixture.limiter,
      options: { concurrency: ConcurrencyLimits.sequential },
      src: directory,
      stats,
    })).rejects.toMatchObject({ code: 'unsupported' });
  });
});

it('skips no-clobber copy races with and without callbacks', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const dest: string = path.join(fixture.root, 'dest');
    const skip = copySupport.counter();
    const race = copySupport.makeFixture(
      runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
        copyFile: copySupport.failingCopy('EEXIST', 'exists'),
      }),
      fixture.root,
    );
    const copied: number = await race.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
      onSkip: skip.onSkip,
    });
    expect(copied).toBe(CollectionSizes.empty);
    expect(skip.count()).toBe(CollectionSizes.single);
    const quiet: number = await race.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    });
    expect(quiet).toEqual(CollectionSizes.empty);
  });
});

it('maps copied-file failures with and without no-clobber', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    const dest: string = path.join(fixture.root, 'dest');
    const denied = copySupport.makeFixture(
      runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
        copyFile: copySupport.failingCopy('EACCES', 'denied'),
      }),
      fixture.root,
    );
    await expect(denied.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.sequential,
      noClobber: true,
    })).rejects.toMatchObject({ code: 'access' });
    await expect(denied.treeCopier.copyTree(source, dest, {
      concurrency: ConcurrencyLimits.sequential,
    })).rejects.toMatchObject({ code: 'access' });
  });
});
