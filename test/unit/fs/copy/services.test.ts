import * as path from 'node:path';
import { expect, it } from 'vitest';
import { seedSupport as copySeedSupport } from '@support/fs/copy/seed-support.js';
import { support as copySupport } from '@support/fs/copy/support.js';

const PASSED_THROUGH_RESULT = 1;

it('creates missing parent directories and maps non-directory parents', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const target: string = path.join(fixture.root, 'a/b/c.txt');
    await fixture.ensureParent.ensureParent(target);
    expect((await fixture.runtime.fs.stat(path.dirname(target))).isDirectory()).toBe(true);
    const blocker: string = await fixture.write('blocker', 'x');
    await expect(fixture.ensureParent.ensureParent(path.join(blocker, 'child')))
      .rejects.toMatchObject({ code: 'exists' });
  });
});

it('rejects preserving metadata for missing or symlinked destinations', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const { file, stats } = await copySeedSupport.fileWithStats(fixture, true);
    const link: string = await fixture.symlink('dest-link', file);
    await expect(fixture.preserver.preserve(link, stats))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.preserver.preserve(path.join(fixture.root, 'missing'), stats))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('runs immediate limiter tasks and propagates failures', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    expect(await fixture.limiter.run(async (): Promise<number> => await Promise.resolve(PASSED_THROUGH_RESULT)))
      .toBe(PASSED_THROUGH_RESULT);
    await expect(fixture.limiter.run(async (): Promise<never> => {
      await Promise.resolve();
      throw new Error('immediate');
    })).rejects.toThrow('immediate');
  });
});
it('preserves metadata without an explicit limiter', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const file: string = await fixture.write('meta.txt', 'meta');
    const stats = await fixture.runtime.fs.stat(file);
    await fixture.preserver.preserve(file, stats);
    expect((await fixture.runtime.fs.lstat(file)).mode).toBe(stats.mode);
  });
});
