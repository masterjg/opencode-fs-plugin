import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FsError } from '@/core/errors/fs-error.js';
import { StatTool } from '@/tools/filesystem/inspect/stat-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('rejects missing paths and maps statfs failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new StatTool()).rejects({ paths: ['missing'] }, 'not-found');
    await writeFixtureSupport.bind(fixture, new StatTool()).rejects({
      follow: true,
      paths: ['missing'],
    }, 'not-found');
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await writeFixtureSupport.bind(fixture, new StatTool()).rejects({
      filesystem: true,
      paths: ['alpha'],
    }, 'access');
  }, {
    runtimeOverrides: { statfs: errorSupport.failingFs('EACCES', 'statfs denied') },
  });
});

it('omits symlink names when readlink fails', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.link('link', 'alpha.txt');
    const result = await writeFixtureSupport.invoke(new StatTool(), fixture, {
      paths: ['link'],
    });
    const rendered = writeFixtureSupport.text(result);
    expect(rendered.includes('->')).toBe(false);
  }, {
    runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') },
  });
});

it('propagates sandbox lstat failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await writeFixtureSupport.bind(fixture, new StatTool()).rejects({
      paths: ['alpha'],
    }, 'access');
  }, {
    sandboxOverrides: {
      /**
       * Handles the lstat operation.
       */
      lstat: async (): Promise<never> => {
        await Promise.resolve();
        throw new FsError('lstat denied', 'access');
      },
    },
  });
});
