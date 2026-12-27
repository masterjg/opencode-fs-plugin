import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { TrashPathResolver } from '@/tools/trash/resolve-trash-path.js';
import { TrashTool } from '@/tools/trash-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

const dataDir = (root: string): string => path.join(path.dirname(root), 'data');
const trashRoot = (root: string): string => path.join(dataDir(root), 'Trash');
const xdgEnv = (root: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
  ['XDG_DATA_HOME', dataDir(root)],
]);

it('moves files and directories into the XDG trash with trashinfo records', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    const result = await writeFixtureSupport.invoke(new TrashTool(), fixture, {
      paths: ['alpha.txt', 'folder'],
    });
    expect(result.metadata).toEqual({
      trash: trashRoot(fixture.root),
      trashed: ['alpha.txt', 'folder'],
    });
    expect(await fixture.exists('alpha.txt')).toBe(false);
    expect(await fixture.exists('folder')).toBe(false);
    expect(await fs.readFile(path.join(
      trashRoot(fixture.root),
      'files',
      'alpha.txt',
    ), 'utf8')).toBe('alpha');
    expect(fixture.permission.trusted).toEqual([[`${trashRoot(fixture.root)}/*`]]);
  }, { env: xdgEnv });
});

it('writes encoded trashinfo records for directories', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('folder/inside.txt', 'inside');
    await writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['folder'] },
    );
    expect(await fs.readFile(path.join(
      trashRoot(fixture.root),
      'files',
      'folder',
      'inside.txt',
    ), 'utf8'))
      .toBe('inside');
    const info = await fs.readFile(
      path.join(
        trashRoot(fixture.root),
        'info',
        'folder.trashinfo',
      ),
      'utf8',
    );
    expect(info).toContain('[Trash Info]');
    expect(info).toContain(`Path=${encodeURIComponent(path.join(fixture.root, 'folder'))}`);
  }, { env: xdgEnv });
});

it('chooses a unique trash name when a record already exists', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const files = path.join(trashRoot(fixture.root), 'files');
    await fs.mkdir(files, { recursive: true });
    await fs.writeFile(path.join(files, 'same.txt'), 'old');
    await fixture.write('same.txt', 'new');
    const result = await writeFixtureSupport.invoke(new TrashTool(), fixture, {
      force: true,
      paths: ['same.txt'],
    });
    expect(result.metadata.trashed).toEqual(['same.txt']);
    expect(await fs.readFile(path.join(files, 'same.txt.1'), 'utf8')).toBe('new');
    expect(await fs.readFile(path.join(
      trashRoot(fixture.root),
      'info',
      'same.txt.1.trashinfo',
    ), 'utf8'))
      .toContain('same.txt');
  }, { env: xdgEnv });
});

it('falls back to HOME for the trash root', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const home = path.join(path.dirname(fixture.root), 'home');
    await fixture.write('alpha.txt', 'alpha');
    const result = await writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['alpha.txt'] },
    );
    expect(result.metadata.trash).toBe(path.join(
      home,
      '.local',
      'share',
      'Trash',
    ));
  }, {
    env: (root: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
      ['HOME', path.join(path.dirname(root), 'home')],
    ]),
  });
});

it('falls back to runtime homedir for the trash root', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture((fixture): void => {
    const resolved = new TrashPathResolver().resolve(fixture.runtime);
    expect(resolved.root).toBe(path.join(
      fixture.runtime.homedir(),
      '.local',
      'share',
      'Trash',
    ));
  }, {
    env: (): Readonly<Record<string, string | undefined>> => ({}),
  });
});

it('maps cross-device rename failures and ignores cleanup failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'cross-device' });
  }, {
    env: xdgEnv,
    runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'cross-device' });
  }, {
    env: xdgEnv,
    runtimeOverrides: {
      rename: errorSupport.failingFs('EXDEV', 'cross device'),
      unlink: errorSupport.failingFs('EACCES', 'cleanup denied'),
    },
  });
});

it('maps rename failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    env: xdgEnv,
    runtimeOverrides: { rename: errorSupport.failingFs('EACCES', 'rename denied') },
  });
});

it('maps directory creation failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(writeFixtureSupport.invoke(
      new TrashTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    env: xdgEnv,
    runtimeOverrides: { mkdir: errorSupport.failingFs('EACCES', 'mkdir denied') },
  });
});
