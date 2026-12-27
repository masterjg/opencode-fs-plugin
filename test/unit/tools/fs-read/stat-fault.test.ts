import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { StatTool } from '@/tools/stat-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('rejects missing paths and maps statfs failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new StatTool(), fixture, { paths: ['missing'] }))
      .rejects.toMatchObject({ code: 'not-found' });
    await expect(writeFixtureSupport.invoke(new StatTool(), fixture, {
      follow: true,
      paths: ['missing'],
    })).rejects.toMatchObject({ code: 'not-found' });
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await expect(writeFixtureSupport.invoke(new StatTool(), fixture, {
      filesystem: true,
      paths: ['alpha'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: { statfs: errorSupport.failingFs('EACCES', 'statfs denied') },
  });
});

it('omits symlink names when readlink fails', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.link('link', 'alpha');
    const result = await writeFixtureSupport.invoke(new StatTool(), fixture, {
      paths: ['link'],
    });
    expect(writeFixtureSupport.text(result)).not.toContain('->');
  }, {
    runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') },
  });
});

it('propagates sandbox lstat failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await expect(writeFixtureSupport.invoke(new StatTool(), fixture, {
      paths: ['alpha'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    sandboxOverrides: {
      lstat: async (): Promise<never> => {
        await Promise.resolve();
        throw new FsError('lstat denied', 'access');
      },
    },
  });
});
