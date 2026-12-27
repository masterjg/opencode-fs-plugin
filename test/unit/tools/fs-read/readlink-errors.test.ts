import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { ReadlinkTool } from '@/tools/readlink-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

const SYMLINK_STATS = { isSymbolicLink: (): boolean => true };

it('maps raw readlink failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await fixture.link('link', 'target.txt');
    await expect(writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'raw',
      paths: ['link'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      readlink: errorSupport.failingFs('EACCES', 'readlink denied'),
    },
  });
});

it('maps canonical realpath failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await expect(writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'canonical',
      paths: ['target.txt'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      realpath: errorSupport.failingFs('EACCES', 'realpath denied'),
    },
  });
});

it('falls back to parent resolution when realpath reports missing', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    const result = await writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'canonical',
      paths: ['target.txt'],
    });
    expect(writeFixtureSupport.text(result)).toBe(
      `${fixture.root}/target.txt\n`,
    );
  }, {
    runtimeOverrides: {
      realpath: errorSupport.failingFs('ENOENT', 'missing'),
    },
  });
});

it('rejects canonical chains beyond the hop limit', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('loop', 'x');
    await expect(writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'canonical',
      paths: ['loop'],
    })).rejects.toMatchObject({
      code: 'io',
      message: 'Too many symbolic links: "loop".',
    });
  }, {
    runtimeOverrides: {
      lstat: async (): Promise<typeof SYMLINK_STATS> => {
        await Promise.resolve();
        return SYMLINK_STATS;
      },
      readlink: async (): Promise<string> => {
        await Promise.resolve();
        return 'next';
      },
      realpath: errorSupport.failingFs('ENOENT', 'missing'),
    },
  });
});

it('maps dangling link read failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('loop', 'x');
    await expect(writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'canonical',
      paths: ['loop'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      lstat: async (): Promise<typeof SYMLINK_STATS> => {
        await Promise.resolve();
        return SYMLINK_STATS;
      },
      readlink: errorSupport.failingFs('EACCES', 'readlink denied'),
      realpath: errorSupport.failingFs('ENOENT', 'missing'),
    },
  });
});
