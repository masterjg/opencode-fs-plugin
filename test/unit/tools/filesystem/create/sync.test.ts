import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import { SyncTool } from '@/tools/filesystem/create/sync-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const SYNCED_PERMISSION_REQUEST_COUNT = 2;

it('syncs explicit files and the default project root', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    const explicit = await writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      { paths: ['alpha.txt'] },
    );
    expect(writeFixtureSupport.text(explicit)).toBe('');
    expect(explicit.metadata).toEqual({ synced: CollectionSizes.single });
    const implicit = await writeFixtureSupport.invoke(
      new SyncTool(),
      fixture,
      {},
    );
    expect(implicit.metadata).toEqual({ synced: CollectionSizes.single });
    expect(fixture.permission.requests).toHaveLength(SYNCED_PERMISSION_REQUEST_COUNT);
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
