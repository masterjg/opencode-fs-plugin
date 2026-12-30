import * as fs from 'node:fs/promises';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';
import type { Stats } from 'node:fs';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('rejects missing ls paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new LsTool()).rejects({ paths: ['missing'] }, 'not-found');
  });
});

it('maps directory read failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('blocked');
    await writeFixtureSupport.bind(fixture, new LsTool()).rejects({ paths: ['blocked'] }, 'access');
  }, {
    runtimeOverrides: { readdir: errorSupport.failingFs('EACCES', 'readdir denied') },
  });
});

it('skips vanished entries during listing', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('mixed/kept', 'k');
    await fixture.write('mixed/gone', 'g');
    const listing = await writeFixtureSupport.invoke(
      new LsTool(),
      fixture,
      { paths: ['mixed'] },
    );
    expect(writeFixtureSupport.text(listing).trim()).toBe('kept');
  }, {
    runtimeOverrides: {
      /**
       * Handles the lstat operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      lstat: async (target: string): Promise<Stats> => {
        if (target.endsWith('gone')) {
          throw errorSupport.codedError('ENOENT', 'gone');
        }
        return await fs.lstat(target);
      },
    },
  });
});

it('omits link targets when readlink fails', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.link('link', 'alpha');
    const listed = await writeFixtureSupport.invoke(new LsTool(), fixture, {
      long: true,
      paths: ['link'],
    });
    expect(writeFixtureSupport.text(listed)).not.toContain('->');
  }, {
    runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') },
  });
});

it('drops dot entries that cannot be lstat-ed with all', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('dir');
    const result = await writeFixtureSupport.invoke(new LsTool(), fixture, {
      all: true,
      paths: ['dir'],
    });
    expect(writeFixtureSupport.text(result)).toBe('');
  }, {
    runtimeOverrides: { lstat: errorSupport.failingFs('ENOENT', 'missing') },
  });
});
