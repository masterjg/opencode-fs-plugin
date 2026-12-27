import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { MvTool } from '@/tools/mv-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('rejects missing sources, invalid destinations, and self-referential moves', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.mkdir('tree');
    await expect(writeFixtureSupport.invoke(
      new MvTool(),
      fixture,
      { destination: 'out' },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'missing-dir',
      sources: ['alpha.txt', 'tree'],
    })).rejects.toMatchObject({ code: 'not-directory' });
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'alpha.txt',
      source: 'alpha.txt',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'tree/inside',
      source: 'tree',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects referent moves and missing sources', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('referent.txt', 'referent');
    await fixture.link('sym', 'referent.txt');
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'referent.txt',
      source: 'sym',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'out',
      source: 'missing.txt',
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('maps non-cross-device rename failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'out.txt',
      source: 'alpha.txt',
    })).rejects.toMatchObject({ code: 'access' });
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  }, {
    runtimeOverrides: { rename: errorSupport.failingFs('EACCES', 'rename denied') },
  });
});

it('falls back to copy-then-remove for files across devices', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const moved = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'copied.txt',
      source: 'alpha.txt',
    });
    expect(moved.metadata).toEqual({ moved: ONE });
    expect(await fixture.read('copied.txt')).toBe('alpha');
    expect(await fixture.exists('alpha.txt')).toBe(false);
  }, {
    runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
  });
});

it('falls back to copy-then-remove for directories across devices', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('source');
    await fixture.write('source/file.txt', 'content');
    const moved = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'moved-source',
      source: 'source',
    });
    expect(moved.metadata).toEqual({ moved: ONE });
    expect(await fixture.read('moved-source/file.txt')).toBe('content');
    expect(await fixture.exists('source')).toBe(false);
  }, {
    runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
  });
});

it('refuses cross-device fallback onto symlinks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('victim.txt', 'victim');
    await fixture.link('dest-link', 'victim.txt');
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'dest-link',
      source: 'alpha.txt',
    })).rejects.toMatchObject({ code: 'invalid' });
    expect(await fixture.read('victim.txt')).toBe('victim');
  }, {
    runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
  });
});

it('reports zero-byte fallback copies as cross-device failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'dest.txt',
      noClobber: true,
      source: 'alpha.txt',
    })).rejects.toMatchObject({ code: 'cross-device' });
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  }, {
    runtimeOverrides: {
      rename: async (source: string, destination: string): Promise<never> => {
        await fs.writeFile(destination, 'raced');
        throw errorSupport.codedError('EXDEV', `cross device ${source}`);
      },
    },
  });
});

it('reports partial fallback copies as cross-device failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('source');
    await fixture.write('source/a.txt', 'a');
    await fixture.write('source/b.txt', 'b');
    await expect(writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'dest',
      noClobber: true,
      source: 'source',
    })).rejects.toMatchObject({ code: 'cross-device' });
    expect(await fixture.read('source/a.txt')).toBe('a');
  }, {
    runtimeOverrides: {
      rename: async (source: string, destination: string): Promise<never> => {
        await fs.mkdir(destination, { recursive: true });
        await fs.writeFile(path.join(destination, 'a.txt'), 'old');
        throw errorSupport.codedError('EXDEV', `cross device ${source}`);
      },
    },
  });
});
