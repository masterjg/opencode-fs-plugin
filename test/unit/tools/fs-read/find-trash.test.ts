import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { ONE } from '@/core/support/numbers/one.js';

/** Computes the data directory next to a fixture root. */
const dataDir = (root: string): string => path.join(path.dirname(root), 'data');

/** Provides an isolated XDG data home for trash tests. */
const xdgEnv = (root: string): Readonly<Record<string, string | undefined>> => ({
  XDG_DATA_HOME: dataDir(root),
});

it('trashes matched files into the XDG trash and asserts trusted access', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const result = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'a.txt',
      paths: ['tree'],
    });
    const root = path.join(dataDir(fixture.root), 'Trash');
    const full = path.join(fixture.root, 'tree', 'a.txt');
    expect(result.metadata).toEqual({
      action: 'trash',
      found: ONE,
      trash: root,
      trashed: [full],
    });
    expect(await fixture.exists('tree/a.txt')).toBe(false);
    expect(await fs.readFile(path.join(root, 'files', 'a.txt'), 'utf8')).toBe('alpha');
    const info = await fs.readFile(path.join(root, 'info', 'a.txt.trashinfo'), 'utf8');
    expect(info).toContain('[Trash Info]');
    expect(info).toContain(`Path=${encodeURIComponent(full)}`);
    expect(fixture.permission.trusted).toEqual([[`${root}/*`]]);
    const requested = fixture.permission.requests.flat()
      .some((entry): boolean => entry.boundary === full);
    expect(requested).toBe(true);
  }, { env: xdgEnv });
});

it('trashes directories and selects unique trash names', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    const files = path.join(dataDir(fixture.root), 'Trash', 'files');
    await fs.mkdir(files, { recursive: true });
    await fs.writeFile(path.join(files, 'folder'), 'old');
    const result = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'folder',
      paths: ['.'],
    });
    expect(result.metadata.trashed).toEqual([path.join(fixture.root, 'folder')]);
    expect(await fs.readFile(path.join(files, 'folder.1', 'inside.txt'), 'utf8')).toBe('inside');
    const info = await fs.readFile(
      path.join(dataDir(fixture.root), 'Trash', 'info', 'folder.1.trashinfo'),
      'utf8',
    );
    expect(info).toContain('folder');
    expect(await fixture.exists('folder')).toBe(false);
  }, { env: xdgEnv });
});

it('maps cross-device trash rename failures with cleanup tolerance', async (): Promise<void> => {
  const cases: readonly Readonly<Record<string, unknown>>[] = [
    { rename: errorSupport.failingFs('EXDEV', 'cross device') },
    {
      rename: errorSupport.failingFs('EXDEV', 'cross device'),
      unlink: errorSupport.failingFs('EACCES', 'cleanup denied'),
    },
  ];
  await Promise.all(cases.map(async (runtimeOverrides): Promise<void> => {
    await findSupport.withFixture(async (fixture): Promise<void> => {
      await fixture.write('alpha.txt', 'alpha');
      await findSupport.rejectsCode(fixture, { action: 'trash', paths: ['alpha.txt'] }, 'cross-device');
    }, {
      env: xdgEnv,
      runtimeOverrides,
    });
  }));
});

it('maps trash rename, info-write, and mkdir failures', async (): Promise<void> => {
  const cases: readonly Readonly<Record<string, unknown>>[] = [
    { rename: errorSupport.failingFs('EACCES', 'rename denied') },
    { writeFile: errorSupport.failingFs('EACCES', 'write denied') },
    { mkdir: errorSupport.failingFs('EACCES', 'mkdir denied') },
  ];
  await Promise.all(cases.map(async (runtimeOverrides): Promise<void> => {
    await findSupport.withFixture(async (fixture): Promise<void> => {
      await fixture.write('alpha.txt', 'alpha');
      await findSupport.rejectsCode(fixture, { action: 'trash', paths: ['alpha.txt'] }, 'access');
    }, {
      env: xdgEnv,
      runtimeOverrides,
    });
  }));
});
