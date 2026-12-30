import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { ReadlinkTool } from '@/tools/filesystem/inspect/readlink-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

const SYMLINK_STATS = {
  /**
   * Implements the configured callback.
   *
   * @returns The resulting value.
   */
  isSymbolicLink: (): boolean => true,
};

/**
 * Handles the lstat symlink operation.
 *
 * @returns The resulting value.
 */
const lstatSymlink = async (): Promise<typeof SYMLINK_STATS> => {
  await Promise.resolve();
  return SYMLINK_STATS;
};

it('maps raw readlink failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await fixture.link('link', 'target.txt');
    await writeFixtureSupport.bind(fixture, new ReadlinkTool()).rejects({
      mode: 'raw',
      paths: ['link'],
    }, 'access');
  }, {
    runtimeOverrides: {
      readlink: errorSupport.failingFs('EACCES', 'readlink denied'),
    },
  });
});

it('maps canonical realpath failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await writeFixtureSupport.bind(fixture, new ReadlinkTool()).rejects({
      mode: 'canonical',
      paths: ['target.txt'],
    }, 'access');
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
    await writeFixtureSupport.bind(fixture, new ReadlinkTool()).rejects({
      mode: 'canonical',
      paths: ['loop'],
    }, 'io');
  }, {
    runtimeOverrides: {
      lstat: lstatSymlink,

      /**
       * Handles the readlink operation.
       *
       * @returns The resulting value.
       */
      readlink: async (): Promise<string> => {
        await Promise.resolve();
        return 'next';
      },
      realpath: errorSupport.failingFs('ENOENT', 'missing'),
    },
  });
});

it('maps dangling link read failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (workspace): Promise<void> => {
    await workspace.write('loop', 'x');
    await writeFixtureSupport.bind(workspace, new ReadlinkTool()).rejects({
      mode: 'canonical',
      paths: ['loop'],
    }, 'access');
  }, {
    runtimeOverrides: {
      lstat: lstatSymlink,
      readlink: errorSupport.failingFs('EACCES', 'readlink denied'),
      realpath: errorSupport.failingFs('ENOENT', 'missing'),
    },
  });
});
