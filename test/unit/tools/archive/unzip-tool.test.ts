import { expect, it } from 'vitest';
import { archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { archiveZipFixtures } from '@support/tools/archive/archive-zip-fixtures.js';
import { UnzipTool } from '@/tools/unzip-tool.js';
import { ZipTool } from '@/tools/zip-tool.js';

it('lists and extracts zip trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub/b.txt', 'beta\n');
    await fixture.link('dir/link', 'sub/b.txt');
    await fixture.invoke(new ZipTool(), {
      archive: 'out.zip',
      paths: ['a.txt', 'dir'],
    });
    const listed = await fixture.invoke(new UnzipTool(), {
      archive: 'out.zip',
      mode: 'list',
    });
    expect(fixture.text(listed)).toContain('dir/sub/b.txt');
    await fixture.invoke(new UnzipTool(), {
      archive: 'out.zip',
      directory: 'out',
      mode: 'extract',
    });
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/dir/sub/b.txt')).toBe('beta\n');
    expect(await fixture.readlink('out/dir/link')).toBe('sub/b.txt');
  });
});

it('applies zip overwrite policies', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'simple.zip', paths: ['a.txt'] });
    await fixture.invoke(new UnzipTool(), {
      archive: 'simple.zip',
      directory: 'plain',
    });
    const skipped = await fixture.invoke(new UnzipTool(), {
      archive: 'simple.zip',
      directory: 'plain',
      noOverwrite: true,
    });
    expect(skipped.metadata).toMatchObject({ archive: 'simple.zip' });
    await expect(fixture.invoke(new UnzipTool(), {
      archive: 'simple.zip',
      directory: 'plain',
    })).rejects.toMatchObject({ code: 'exists' });
    await fixture.invoke(new UnzipTool(), {
      archive: 'simple.zip',
      directory: 'plain',
      overwrite: true,
    });
    await fixture.invoke(new UnzipTool(), {
      archive: 'simple.zip',
      directory: 'fresh',
    });
    expect(await fixture.read('fresh/a.txt')).toBe('alpha\n');
  });
});

it('rejects encrypted zips', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'out.zip', paths: ['a.txt'] });
    const bytes = await fixture.readBytes('out.zip');
    await fixture.runtime.fs.writeFile(
      `${fixture.root}/encrypted.zip`,
      archiveZipFixtures.encrypt(bytes),
    );
    await expect(fixture.invoke(new UnzipTool(), {
      archive: 'encrypted.zip',
      directory: 'out',
    })).rejects.toMatchObject({ code: 'io' });
  });
});

it('rejects corrupt and missing zips', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new ZipTool(), { archive: 'out.zip', paths: ['a.txt'] });
    const bytes = await fixture.readBytes('out.zip');
    await fixture.runtime.fs.writeFile(
      `${fixture.root}/corrupt.zip`,
      archiveZipFixtures.corruptCentral(bytes),
    );
    await expect(fixture.invoke(new UnzipTool(), {
      archive: 'corrupt.zip',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'io' });
    await expect(fixture.invoke(new UnzipTool(), {
      archive: 'missing.zip',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('rejects unsafe symlink members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.link('escape', '../outside');
    await fixture.invoke(new ZipTool(), {
      archive: 'escape.zip',
      paths: ['escape'],
    });
    await expect(fixture.invoke(new UnzipTool(), {
      archive: 'escape.zip',
      directory: 'escaped',
    })).rejects.toMatchObject({ code: 'archive' });
  });
});
