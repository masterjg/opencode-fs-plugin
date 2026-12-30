import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import { support as findSupport } from '@support/tools/search/find/support.js';
import { trashSupport } from '@support/tools/filesystem/trash-support.js';

it('trashes matched files into the XDG trash and asserts trusted access', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const result = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'a.txt',
      paths: ['tree'],
    });
    const root = trashSupport.trashRoot(fixture.root);
    const full = findSupport.path(fixture, 'tree/a.txt');
    expect(result.metadata).toMatchObject({
      action: 'trash',
      found: CollectionSizes.single,
      trash: root,
    });
    expect(result.metadata.trashed).toEqual([full]);
    expect(await fixture.exists('tree/a.txt')).toBe(false);
    expect(await trashSupport.readFile(root, 'files/a.txt')).toBe('alpha');
    const info = await trashSupport.readFile(root, 'info/a.txt.trashinfo');
    expect(info).toContain('[Trash Info]');
    expect(info).toContain(`Path=${encodeURIComponent(full)}`);
    expect(fixture.permission.trusted).toEqual([[`${root}/*`]]);
    const requested = fixture.permission.requests.flat()
      .some((entry): boolean => entry.boundary === full);
    expect(requested).toBe(true);
  }, { env: trashSupport.xdgEnv });
});

it('trashes directories and selects unique trash names', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    const root = trashSupport.trashRoot(fixture.root);
    const files = trashSupport.filesRoot(fixture.root);
    await fs.mkdir(files, { recursive: true });
    await fs.writeFile(path.join(files, 'folder'), 'old');
    const result = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'folder',
      paths: ['.'],
    });
    expect(result.metadata.trashed).toEqual([findSupport.path(fixture, 'folder')]);
    expect(await trashSupport.readFile(root, 'files/folder.1/inside.txt')).toBe('inside');
    const info = await trashSupport.readFile(root, 'info/folder.1.trashinfo');
    expect(info).toContain('folder');
    expect(await fixture.exists('folder')).toBe(false);
  }, { env: trashSupport.xdgEnv });
});

it('maps cross-device trash rename failures with cleanup tolerance', async (): Promise<void> => {
  await findSupport.eachFixture([
    {
      env: trashSupport.xdgEnv,
      runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
    },
    {
      env: trashSupport.xdgEnv,
      runtimeOverrides: {
        rename: errorSupport.failingFs('EXDEV', 'cross device'),
        unlink: errorSupport.failingFs('EACCES', 'cleanup denied'),
      },
    },
  ], async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await findSupport.rejectsCode(
      fixture,
      { action: 'trash', paths: ['alpha.txt'] },
      'cross-device',
    );
  });
});

it('maps trash rename, info-write, and mkdir failures', async (): Promise<void> => {
  const failures = [
    {
      env: trashSupport.xdgEnv,
      runtimeOverrides: { rename: errorSupport.failingFs('EACCES', 'rename denied') },
    },
    {
      env: trashSupport.xdgEnv,
      runtimeOverrides: { writeFile: errorSupport.failingFs('EACCES', 'write denied') },
    },
    {
      env: trashSupport.xdgEnv,
      runtimeOverrides: { mkdir: errorSupport.failingFs('EACCES', 'mkdir denied') },
    },
  ];
  await findSupport.eachFixture(failures, async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(findSupport.invoke(fixture, {
      action: 'trash',
      paths: ['alpha.txt'],
    })).rejects.toMatchObject({ code: 'access' });
  });
});
