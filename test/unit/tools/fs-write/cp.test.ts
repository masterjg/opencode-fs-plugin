import { expect, it } from 'vitest';
import { CpTool } from '@/tools/cp-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OLD_EPOCH_MS = 1_000_000;
const NEW_EPOCH_MS = 2_000_000;
const OLD_DATE = new Date(OLD_EPOCH_MS);
const NEW_DATE = new Date(NEW_EPOCH_MS);

it('copies files with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const file = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'out.txt',
      source: 'alpha.txt',
      verbose: true,
    });
    expect(writeFixtureSupport.text(file)).toBe(`'alpha.txt' -> '${fixture.root}/out.txt'`);
    expect(file.metadata).toEqual({
      copied: ONE,
      force: false,
      jobs: ONE,
    });
    expect(await fixture.read('out.txt')).toBe('alpha');
  });
});

it('copies directories recursively and preserves metadata', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.write('tree/sub/file.txt', 'nested');
    const directory = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'copy',
      preserve: true,
      recursive: true,
      source: 'tree',
    });
    expect(directory.metadata).toEqual({
      copied: THREE,
      force: false,
      jobs: ONE,
    });
    expect(await fixture.read('copy/sub/file.txt')).toBe('nested');
  });
});

it('copies archive directories and dangling symlinks without dereference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await fixture.write('tree/file.txt', 'file');
    await fixture.link('tree/link', 'file.txt');
    await fixture.link('dangling', 'missing-target');
    const archive = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      archive: true,
      destination: 'archive',
      source: 'tree',
    });
    expect(archive.metadata.copied).toBe(THREE);
    expect((await fixture.lstat('archive/link')).isSymbolicLink()).toBe(true);
    const dangling = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      dereference: false,
      destination: 'dangling-copy',
      source: 'dangling',
    });
    expect(dangling.metadata.copied).toBe(ONE);
    expect((await fixture.lstat('dangling-copy')).isSymbolicLink()).toBe(true);
  });
});

it('copies regular files without dereference and follows symlinks when enabled', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await fixture.write('tree/file.txt', 'file');
    await fixture.link('tree/link', 'file.txt');
    const plain = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      dereference: false,
      destination: 'plain-link',
      recursive: true,
      source: 'tree/file.txt',
    });
    expect(plain.metadata.copied).toBe(ONE);
    const followed = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      archive: false,
      dereference: true,
      destination: 'followed',
      preserve: true,
      recursive: true,
      source: 'tree/link',
    });
    expect(followed.metadata.copied).toBe(ONE);
    expect((await fixture.lstat('followed')).isSymbolicLink()).toBe(false);
  });
});

it('copies multiple sources into an existing directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('beta.txt', 'beta');
    await fixture.mkdir('dest');
    const multiple = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'dest',
      force: true,
      sources: ['alpha.txt', 'beta.txt'],
    });
    expect(multiple.metadata).toEqual({
      copied: TWO,
      force: true,
      jobs: TWO,
    });
    expect(await fixture.read('dest/alpha.txt')).toBe('alpha');
    expect(await fixture.read('dest/beta.txt')).toBe('beta');
  });
});

it('honors no-clobber for existing and missing destinations', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('existing.txt', 'old');
    const noClobber = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'existing.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(noClobber.metadata.copied).toBe(ZERO);
    expect(await fixture.read('existing.txt')).toBe('old');
    const missing = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'fresh.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(missing.metadata.copied).toBe(ONE);
  });
});

it('skips update copies when the destination is newer', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('updated.txt', 'old-content');
    await fixture.utimes(
      'alpha.txt',
      OLD_DATE,
      OLD_DATE,
    );
    await fixture.utimes(
      'updated.txt',
      NEW_DATE,
      NEW_DATE,
    );
    const skipped = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'updated.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(skipped.metadata.copied).toBe(ZERO);
    expect(await fixture.read('updated.txt')).toBe('old-content');
  });
});

it('copies update targets when the source is newer', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('updated.txt', 'old-content');
    await fixture.utimes(
      'updated.txt',
      OLD_DATE,
      OLD_DATE,
    );
    await fixture.utimes(
      'alpha.txt',
      NEW_DATE,
      NEW_DATE,
    );
    const copied = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'updated.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(copied.metadata.copied).toBe(ONE);
    expect(await fixture.read('updated.txt')).toBe('alpha');
  });
});

it('follows internal symlink destinations without replacing the link', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('victim.txt', 'victim');
    await fixture.link('dest-link', 'victim.txt');
    const copied = await writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'dest-link',
      source: 'alpha.txt',
    });
    expect(copied.metadata.copied).toBe(ONE);
    expect((await fixture.lstat('dest-link')).isSymbolicLink()).toBe(true);
    expect(await fixture.read('victim.txt')).toBe('alpha');
  });
});
