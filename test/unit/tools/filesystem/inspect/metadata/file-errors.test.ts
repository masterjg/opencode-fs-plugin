import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FileTool } from '@/tools/filesystem/inspect/file-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('maps open failures while reading file samples', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await writeFixtureSupport.bind(fixture, new FileTool()).rejects({ paths: ['a.txt'] }, 'access');
  }, {
    runtimeOverrides: { open: errorSupport.failingFs('EACCES', 'open denied') },
  });
});

it('maps read failures and closes opened handles', async (): Promise<void> => {
  let closed: boolean = false;

  /**
   * Handles the fake open operation.
   *
   * @returns The resulting value.
   */
  const fakeOpen = async (): Promise<{
    readonly close: () => Promise<void>;
    readonly read: () => Promise<never>;
  }> => {
    await Promise.resolve();
    return {
      /**
       * Closes the configured value.
       */
      close: async (): Promise<void> => {
        closed = true;
        await Promise.resolve();
      },
      read: errorSupport.failingFs('EIO', 'read denied'),
    };
  };
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await writeFixtureSupport.bind(fixture, new FileTool()).rejects({ paths: ['a.txt'] }, 'io');
    expect(closed).toBe(true);
  }, { runtimeOverrides: { open: fakeOpen } });
});
