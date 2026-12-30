import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { trashSupport } from '@support/tools/filesystem/trash-support.js';
import { XdgHomeTrash } from '@/core/fs/trash/xdg-home-trash.js';

const EMPTY_ENV: Readonly<Record<string, string | undefined>> = {};

it('moves files and directories into the XDG trash with trashinfo records', async (): Promise<void> => {
  await trashSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    const result = await fixture.invoke({ paths: ['alpha.txt', 'folder'] });
    expect(result.metadata).toEqual({
      trash: trashSupport.trashRoot(fixture.root),
      trashed: ['alpha.txt', 'folder'],
    });
    expect(await fixture.exists('alpha.txt')).toBe(false);
    expect(await fixture.exists('folder')).toBe(false);
    expect(await fs.readFile(path.join(
      trashSupport.trashRoot(fixture.root),
      'files',
      'alpha.txt',
    ), 'utf8')).toBe('alpha');
    expect(fixture.permission.trusted).toEqual([[`${trashSupport.trashRoot(fixture.root)}/*`]]);
  });
});

it('writes encoded trashinfo records for directories', async (): Promise<void> => {
  await trashSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    await fixture.invoke({ paths: ['folder'] });
    expect(await fs.readFile(path.join(
      trashSupport.trashRoot(fixture.root),
      'files',
      'folder',
      'inside.txt',
    ), 'utf8')).toBe('inside');
    const info = await fs.readFile(
      path.join(
        trashSupport.trashRoot(fixture.root),
        'info',
        'folder.trashinfo',
      ),
      'utf8',
    );
    expect(info).toContain('[Trash Info]');
    expect(info).toContain(`Path=${encodeURIComponent(path.join(fixture.root, 'folder'))}`);
  });
});

it('chooses a unique trash name when a record already exists', async (): Promise<void> => {
  await trashSupport.withFixture(async (fixture): Promise<void> => {
    const files = path.join(trashSupport.trashRoot(fixture.root), 'files');
    await fs.mkdir(files, { recursive: true });
    await fs.writeFile(path.join(files, 'same.txt'), 'old');
    await fixture.write('same.txt', 'new');
    const result = await fixture.invoke({ force: true, paths: ['same.txt'] });
    expect(result.metadata.trashed).toEqual(['same.txt']);
    expect(await fs.readFile(path.join(files, 'same.txt.1'), 'utf8')).toBe('new');
    expect(await fs.readFile(
      path.join(
        trashSupport.trashRoot(fixture.root),
        'info',
        'same.txt.1.trashinfo',
      ),
      'utf8',
    )).toContain('same.txt');
  });
});

it('falls back to HOME for the trash root', async (): Promise<void> => {
  await trashSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const result = await fixture.invoke({ paths: ['alpha.txt'] });
    expect(result.metadata.trash).toBe(path.join(
      path.dirname(fixture.root),
      'home',
      '.local',
      'share',
      'Trash',
    ));
  }, {
    /**
     * Handles the env operation.
     *
     * @param root The root input.
     * @returns The resulting value.
     */
    env: (root: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
      ['HOME', path.join(path.dirname(root), 'home')],
    ]),
  });
});

it('falls back to runtime homedir for the trash root', async (): Promise<void> => {
  await trashSupport.withFixture((fixture): void => {
    const resolved = new XdgHomeTrash(fixture.runtime).resolve();
    expect(resolved.root).toBe(path.join(
      fixture.runtime.homedir(),
      '.local',
      'share',
      'Trash',
    ));
  }, {
    /**
     * Supplies an environment without HOME overrides for the trash check.
     *
     * @returns The resulting value.
     */
    env: (): Readonly<Record<string, string | undefined>> => EMPTY_ENV,
  });
});

it('maps cross-device, rename, cleanup, and directory creation failures', async (): Promise<void> => {
  const renameCross = { rename: errorSupport.failingFs('EXDEV', 'cross device') };
  await trashSupport.expectFailure('cross-device', { runtimeOverrides: renameCross });
  await trashSupport.expectFailure('cross-device', {
    runtimeOverrides: {
      ...renameCross,
      unlink: errorSupport.failingFs('EACCES', 'cleanup denied'),
    },
  });
  await trashSupport.expectFailure('access', {
    runtimeOverrides: { rename: errorSupport.failingFs('EACCES', 'rename denied') },
  });
  await trashSupport.expectFailure('access', {
    runtimeOverrides: { mkdir: errorSupport.failingFs('EACCES', 'mkdir denied') },
  });
});
