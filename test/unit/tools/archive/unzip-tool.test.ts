import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { toolSupport as archiveToolSupport } from '@support/tools/archive/tool-support.js';
import { zipFixtures as archiveZipFixtures } from '@support/tools/archive/zip-fixtures.js';
import { UnzipTool } from '@/tools/archive/unzip-tool.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

it('lists and extracts zip trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await archiveToolSupport.seedInputs(fixture, true);
    const zip = archiveToolSupport.bind(fixture, new ZipTool());

    const unzip = archiveToolSupport.bind(fixture, new UnzipTool());
    await zip.invoke({ archive: 'out.zip', paths: ['a.txt', 'dir'] });
    const listed = await unzip.invoke(archiveToolSupport.listInput('out.zip'));
    expect(fixture.text(listed)).toContain('dir/sub/b.txt');
    await unzip.invoke(archiveToolSupport.extractInput('out.zip', 'out'));
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/dir/sub/b.txt')).toBe('beta\n');
    expect(await fixture.readlink('out/dir/link')).toBe('sub/b.txt');
  });
});

it('applies zip overwrite policies', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'simple.zip', paths: ['a.txt'] });
    const unzip = archiveToolSupport.bind(fixture, new UnzipTool());
    await unzip.invoke({ archive: 'simple.zip', directory: 'plain' });
    const skipped = await unzip.invoke({
      archive: 'simple.zip',
      directory: 'plain',
      noOverwrite: true,
    });
    expect(skipped.metadata).toMatchObject({ archive: 'simple.zip' });
    await unzip.rejects({ archive: 'simple.zip', directory: 'plain' }, 'exists');
    await unzip.invoke({
      archive: 'simple.zip',
      directory: 'plain',
      overwrite: true,
    });
    await unzip.invoke({ archive: 'simple.zip', directory: 'fresh' });
    expect(await fixture.read('fresh/a.txt')).toBe('alpha\n');
  });
});

it('rejects encrypted, corrupt, and missing zips', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const unzip = archiveToolSupport.bind(fixture, new UnzipTool());

    const bytes = await archiveToolSupport.zipBytes(fixture);
    await fixture.runtime.fs.writeFile(
      `${fixture.root}/encrypted.zip`,
      archiveZipFixtures.encrypt(bytes),
    );
    await unzip.rejects(archiveToolSupport.extractInput('encrypted.zip', 'out'), 'io');
    await fixture.runtime.fs.writeFile(
      `${fixture.root}/corrupt.zip`,
      archiveZipFixtures.corruptCentral(bytes),
    );
    await unzip.rejects(archiveToolSupport.listInput('corrupt.zip'), 'io');
    await unzip.rejects(archiveToolSupport.listInput('missing.zip'), 'not-found');
  });
});

it('rejects unsafe symlink members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.link('escape', '../outside');
    await fixture.invoke(new ZipTool(), {
      archive: 'escape.zip',
      paths: ['escape'],
    });
    const unzip = archiveToolSupport.bind(fixture, new UnzipTool());
    await unzip.rejects(archiveToolSupport.extractInput('escape.zip', 'escaped'), 'archive');
  });
});
