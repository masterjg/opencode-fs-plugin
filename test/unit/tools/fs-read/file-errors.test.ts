import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FileTool } from '@/tools/file-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('maps open failures while reading file samples', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await expect(writeFixtureSupport.invoke(new FileTool(), fixture, { paths: ['a.txt'] }))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: { open: errorSupport.failingFs('EACCES', 'open denied') },
  });
});

it('maps read failures and closes opened handles', async (): Promise<void> => {
  let closed: boolean = false;
  const fakeOpen = async (): Promise<{
    readonly close: () => Promise<void>;
    readonly read: () => Promise<never>;
  }> => {
    await Promise.resolve();
    return {
      close: async (): Promise<void> => {
        closed = true;
        await Promise.resolve();
      },
      read: errorSupport.failingFs('EIO', 'read denied'),
    };
  };
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await expect(writeFixtureSupport.invoke(new FileTool(), fixture, { paths: ['a.txt'] }))
      .rejects.toMatchObject({ code: 'io' });
    expect(closed).toBe(true);
  }, { runtimeOverrides: { open: fakeOpen } });
});
