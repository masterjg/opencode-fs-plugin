import * as path from 'node:path';
import { expect, it } from 'vitest';
import { archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { TarExcludeFilter } from '@/tools/tar/tar-exclude-filter.js';
import { TarTool } from '@/tools/tar-tool.js';

it('creates and lists tar trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub/b.txt', 'beta\n');
    await fixture.link('dir/link', 'sub/b.txt');
    const created = await fixture.invoke(new TarTool(), {
      archive: 'out.tar',
      mode: 'create',
      paths: ['a.txt', 'dir'],
      verbose: true,
    });
    expect(fixture.text(created)).toContain('a.txt');
    expect(created.metadata).toMatchObject({ archive: 'out.tar' });
    expect(created.metadata.members).toContain('dir');
    const listed = await fixture.invoke(new TarTool(), {
      archive: 'out.tar',
      mode: 'list',
    });
    expect(fixture.text(listed)).toContain('dir/sub/b.txt');
  });
});

it('extracts tar trees into new and existing directories', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub/b.txt', 'beta\n');
    await fixture.link('dir/link', 'sub/b.txt');
    await fixture.invoke(new TarTool(), {
      archive: 'out.tar',
      mode: 'create',
      paths: ['a.txt', 'dir'],
    });
    await fixture.invoke(new TarTool(), {
      archive: 'out.tar',
      directory: 'out',
      mode: 'extract',
    });
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/dir/sub/b.txt')).toBe('beta\n');
    expect(await fixture.readlink('out/dir/link')).toBe('sub/b.txt');
    await fixture.mkdir('existing');
    await fixture.invoke(new TarTool(), {
      archive: 'out.tar',
      directory: 'existing',
      mode: 'extract',
    });
    expect(await fixture.read('existing/a.txt')).toBe('alpha\n');
  });
});

it('creates gzip archives excluding entries and extracts with stripComponents', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/keep.txt', 'keep\n');
    await fixture.write('dir/skip.txt', 'skip\n');
    await fixture.write('dir/sub/deep.txt', 'deep\n');
    const tgz = await fixture.invoke(new TarTool(), {
      archive: 'a.tgz',
      exclude: ['skip.txt', 'sub'],
      mode: 'create',
      paths: ['a.txt', 'dir'],
    });
    expect(tgz.metadata.members).toContain('dir/keep.txt');
    expect(tgz.metadata.members).not.toContain('dir/skip.txt');
    expect(tgz.metadata.members).not.toContain('dir/sub/deep.txt');
    await fixture.invoke(new TarTool(), {
      archive: 'a.tgz',
      directory: 'out',
      mode: 'extract',
      stripComponents: ONE,
    });
    expect(await fixture.read('out/keep.txt')).toBe('keep\n');
    expect(await fixture.exists('out/a.txt')).toBe(false);
  });
});

it('creates archives relative to base directories and explicit gzip', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('base/inner.txt', 'inner\n');
    const based = await fixture.invoke(new TarTool(), {
      archive: 'base.tar',
      directory: 'base',
      mode: 'create',
      paths: ['inner.txt', '../a.txt'],
    });
    expect(based.metadata.members).toContain('inner.txt');
    expect(based.metadata.members).toContain('a.txt');
    await fixture.invoke(new TarTool(), {
      archive: 'explicit.tar',
      gzip: true,
      mode: 'create',
      paths: ['a.txt'],
    });
    expect(await fixture.exists('explicit.tar')).toBe(true);
  });
});

it('supports inline tar input and empty paths', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const stream = await fixture.invoke(new TarTool(), {
      archive: 'stream.tar',
      input: 'hello',
      member: 'hello.txt',
      mode: 'create',
      verbose: true,
    });
    expect(fixture.text(stream)).toBe('hello.txt\n');
    const listed = await fixture.invoke(new TarTool(), {
      archive: 'stream.tar',
      mode: 'list',
    });
    expect(fixture.text(listed)).toBe('hello.txt\n');
    const emptyPaths = await fixture.invoke(new TarTool(), {
      archive: 'empty.tar',
      input: 'empty',
      mode: 'create',
      paths: [],
    });
    expect(emptyPaths.metadata).toMatchObject({ archive: 'empty.tar', members: ['stdin'] });
  });
});

it('rejects invalid tar create requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new TarTool(), {
      archive: 'bad.tar',
      input: 'x',
      member: '',
      mode: 'create',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new TarTool(), {
      archive: 'bad.tar',
      member: 'x',
      mode: 'create',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('reports missing and corrupt tar archives', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new TarTool(), {
      archive: 'missing.tar',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'not-found' });
    await fixture.write('bad.tgz', 'not gzip');
    await expect(fixture.invoke(new TarTool(), {
      archive: 'bad.tgz',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'io' });
  });
});

it('accepts absolute source paths', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    const absolute = await fixture.invoke(new TarTool(), {
      archive: 'absolute.tar',
      mode: 'create',
      paths: [path.join(fixture.root, 'a.txt')],
    });
    expect(absolute.metadata).toMatchObject({ members: ['a.txt'] });
  });
});

it('prunes excluded directory trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await fixture.write('tree/file.txt', 'x');
    const dirEntry = {
      name: 'tree',
      path: `${fixture.root}/tree`,
      stats: await fixture.lstat('tree'),
    };
    const childEntry = {
      name: 'file.txt',
      path: `${fixture.root}/tree/file.txt`,
      stats: await fixture.lstat('tree/file.txt'),
    };
    const filter = new TarExcludeFilter(
      (member: string): boolean => member === 'tree' || member === 'tree/file.txt',
    );
    expect(filter.include(dirEntry, 'tree')).toBe(false);
    expect(filter.include(dirEntry, 'tree')).toBe(false);
    expect(filter.include(childEntry, 'tree/file.txt')).toBe(false);
    expect(new TarExcludeFilter(NO_VALUE).include(childEntry, 'anything')).toBe(true);
    expect(new TarExcludeFilter((): boolean => true).include(childEntry, 'x')).toBe(false);
  });
});
