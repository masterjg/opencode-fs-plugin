import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { toolSupport as archiveToolSupport } from '@support/tools/archive/tool-support.js';
import { FIVE } from '@/core/support/numbers/digits/five.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

const ONE = 1;
const NINE = 9;

it('creates zip archives from paths and levels', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const zip = archiveToolSupport.bind(fixture, new ZipTool());
    await archiveToolSupport.seedInputs(fixture, true);
    const created = await zip.invoke({ archive: 'out.zip', paths: ['a.txt', 'dir'] });
    expect(created.metadata).toMatchObject({ archive: 'out.zip', members: FIVE });
    expect(await fixture.exists('out.zip')).toBe(true);
    const level = await zip.invoke({
      archive: 'level.zip',
      level: NINE,
      paths: ['a.txt'],
    });
    expect(level.metadata).toMatchObject({ archive: 'level.zip', members: ONE });
  });
});

it('reports missing zip sources', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const zip = archiveToolSupport.bind(fixture, new ZipTool());
    await zip.rejects({ archive: 'bad.zip', paths: ['missing.txt'] }, 'not-found');
  });
});

it('creates zip archives from inline input and member names', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const zip = archiveToolSupport.bind(fixture, new ZipTool());
    const inline = await zip.invoke({
      archive: 'inline.zip',
      input: 'inline',
    });
    expect(inline.metadata).toMatchObject({ archive: 'inline.zip', members: ONE });
    const named = await zip.invoke({
      archive: 'named.zip',
      input: 'named',
      level: ZERO,
      member: 'nested/name.txt',
    });
    expect(named.metadata).toMatchObject({ archive: 'named.zip', members: ONE });
    const emptyPaths = await zip.invoke({
      archive: 'empty.zip',
      input: 'empty',
      paths: [],
    });
    expect(emptyPaths.metadata).toMatchObject({ archive: 'empty.zip', members: ONE });
  });
});

it('rejects invalid zip requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const zip = archiveToolSupport.bind(fixture, new ZipTool());
    await zip.rejects({
      archive: 'bad.zip',
      input: 'x',
      member: '',
    }, 'invalid');
    await zip.rejects({ archive: 'bad.zip' }, 'invalid');
  });
});
