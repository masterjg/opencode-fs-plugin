import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SyncTool } from '@/tools/filesystem/create/sync-tool.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

it('syncs explicit files and the default project root', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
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
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new SyncTool()).rejects({ paths: ['alpha.txt'] }, 'access');
    await writeFixtureSupport.bind(fixture, new SyncTool()).rejects({ paths: ['missing.txt'] }, 'not-found');
  }, {
    runtimeOverrides: {
      open: errorSupport.failingFs('EACCES', 'open denied'),
    },
  });
});
