import { expect, it } from 'vitest';
import { archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import { ZipTool } from '@/tools/zip-tool.js';

const ONE = 1;
const NINE = 9;

it('creates zip archives from paths and levels', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub/b.txt', 'beta\n');
    await fixture.link('dir/link', 'sub/b.txt');
    const created = await fixture.invoke(new ZipTool(), {
      archive: 'out.zip',
      paths: ['a.txt', 'dir'],
    });
    expect(created.metadata).toMatchObject({ archive: 'out.zip', members: FIVE });
    expect(await fixture.exists('out.zip')).toBe(true);
    const level = await fixture.invoke(new ZipTool(), {
      archive: 'level.zip',
      level: NINE,
      paths: ['a.txt'],
    });
    expect(level.metadata).toMatchObject({ archive: 'level.zip', members: ONE });
  });
});

it('reports missing zip sources', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new ZipTool(), {
      archive: 'bad.zip',
      paths: ['missing.txt'],
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('creates zip archives from inline input and member names', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const inline = await fixture.invoke(new ZipTool(), {
      archive: 'inline.zip',
      input: 'inline',
    });
    expect(inline.metadata).toMatchObject({ archive: 'inline.zip', members: ONE });
    const named = await fixture.invoke(new ZipTool(), {
      archive: 'named.zip',
      input: 'named',
      level: ZERO,
      member: 'nested/name.txt',
    });
    expect(named.metadata).toMatchObject({ archive: 'named.zip', members: ONE });
    const emptyPaths = await fixture.invoke(new ZipTool(), {
      archive: 'empty.zip',
      input: 'empty',
      paths: [],
    });
    expect(emptyPaths.metadata).toMatchObject({ archive: 'empty.zip', members: ONE });
  });
});

it('rejects invalid zip requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new ZipTool(), {
      archive: 'bad.zip',
      input: 'x',
      member: '',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new ZipTool(), { archive: 'bad.zip' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
