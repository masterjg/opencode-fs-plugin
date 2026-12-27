import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SyncTool } from '@/tools/sync-tool.js';
import { TWO } from '@/core/support/numbers/two.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('syncs explicit files and the default project root', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const explicit = await writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      { paths: ['alpha.txt'] },
    );
    expect(writeFixtureSupport.text(explicit)).toBe('');
    expect(explicit.metadata).toEqual({ synced: ONE });
    const implicit = await writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      {},
    );
    expect(implicit.metadata).toEqual({ synced: ONE });
    expect(fixture.permission.requests).toHaveLength(TWO);
  });
});

it('maps sync open failures and missing paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'access' });
    await expect(writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      { paths: ['missing.txt'] },
    ))
      .rejects.toMatchObject({ code: 'not-found' });
  }, {
    runtimeOverrides: {
      open: errorSupport.failingFs('EACCES', 'open denied'),
    },
  });
});
