import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { CpTool } from '@/tools/filesystem/create/cp-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';
import { toolSupport as writeToolSupport } from '@support/tools/filesystem/write/tool-support.js';

const TREE_COPIED_ENTRY_COUNT = 3;
const PAIR_COPY_COUNT = 2;
const PAIR_JOB_COUNT = 2;

it('copies files with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    const file = await writeToolSupport.bind(fixture, new CpTool()).invoke({
      destination: 'out.txt',
      source: 'alpha.txt',
      verbose: true,
    });
    expect(writeFixtureSupport.text(file)).toBe(`'alpha.txt' -> '${fixture.root}/out.txt'`);
    expect(file.metadata).toEqual({
      copied: CollectionSizes.single,
      force: false,
      jobs: CollectionSizes.single,
    });
    expect(await fixture.read('out.txt')).toBe('alpha');
  });
});

it('copies directories recursively and preserves metadata', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.write('tree/sub/file.txt', 'nested');
    const directory = await writeToolSupport.bind(fixture, new CpTool()).invoke({
      destination: 'copy',
      preserve: true,
      recursive: true,
      source: 'tree',
    });
    expect(directory.metadata).toEqual({
      copied: TREE_COPIED_ENTRY_COUNT,
      force: false,
      jobs: CollectionSizes.single,
    });
    expect(await fixture.read('copy/sub/file.txt')).toBe('nested');
  });
});

it('copies archive directories and dangling symlinks without dereference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedLinkedTree(fixture);
    await fixture.link('dangling', 'missing-target');
    const cp = writeToolSupport.bind(fixture, new CpTool());
    const archive = await cp.invoke({
      archive: true,
      destination: 'archive',
      source: 'tree',
    });
    expect(archive.metadata.copied).toBe(TREE_COPIED_ENTRY_COUNT);
    expect((await fixture.lstat('archive/link')).isSymbolicLink()).toBe(true);
    const dangling = await cp.invoke({
      dereference: false,
      destination: 'dangling-copy',
      source: 'dangling',
    });
    expect(dangling.metadata.copied).toBe(CollectionSizes.single);
    expect((await fixture.lstat('dangling-copy')).isSymbolicLink()).toBe(true);
  });
});

it('copies regular files and follows symlinks by default', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedLinkedTree(fixture);
    const cp = writeToolSupport.bind(fixture, new CpTool());
    const plain = await cp.invoke({
      dereference: false,
      destination: 'plain-link',
      recursive: true,
      source: 'tree/file.txt',
    });
    expect(plain.metadata.copied).toBe(CollectionSizes.single);
    const followed = await cp.invoke({
      destination: 'followed',
      recursive: true,
      source: 'tree/link',
    });
    expect(followed.metadata.copied).toBe(CollectionSizes.single);
    expect((await fixture.lstat('followed')).isSymbolicLink()).toBe(false);
  });
});

it('copies multiple sources into an existing directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedAlphaBetaDest(fixture);
    const multiple = await writeToolSupport.bind(fixture, new CpTool()).invoke({
      destination: 'dest',
      force: true,
      sources: ['alpha.txt', 'beta.txt'],
    });
    expect(multiple.metadata).toEqual({
      copied: PAIR_COPY_COUNT,
      force: true,
      jobs: PAIR_JOB_COUNT,
    });
    expect(await fixture.read('dest/alpha.txt')).toBe('alpha');
    expect(await fixture.read('dest/beta.txt')).toBe('beta');
  });
});

it('honors no-clobber for existing and missing destinations', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('existing.txt', 'old');
    const cp = writeToolSupport.bind(fixture, new CpTool());
    const noClobber = await cp.invoke({
      destination: 'existing.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(noClobber.metadata.copied).toBe(CollectionSizes.empty);
    expect(await fixture.read('existing.txt')).toBe('old');
    const quietVerbose = await cp.invoke({
      destination: 'existing.txt',
      noClobber: true,
      source: 'alpha.txt',
      verbose: true,
    });
    expect(writeFixtureSupport.text(quietVerbose)).toBe('');
    const missing = await cp.invoke({
      destination: 'fresh.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(missing.metadata.copied).toBe(CollectionSizes.single);
  });
});

it.each([false, true])('applies update copies when sourceNewer is %s', async (sourceNewer: boolean): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedUpdatePair(fixture, {
      destination: 'updated.txt',
      sourceNewer,
    });
    const result = await writeToolSupport.bind(fixture, new CpTool()).invoke({
      destination: 'updated.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(result.metadata.copied).toBe(
      sourceNewer ? CollectionSizes.single : CollectionSizes.empty,
    );
    expect(await fixture.read('updated.txt')).toBe(sourceNewer ? 'alpha' : 'old-content');
  });
});

it('follows internal symlink destinations without replacing the link', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedSymlinkDestination(fixture);
    const copied = await writeToolSupport.bind(fixture, new CpTool()).invoke({
      destination: 'dest-link',
      source: 'alpha.txt',
    });
    expect(copied.metadata.copied).toBe(CollectionSizes.single);
    expect((await fixture.lstat('dest-link')).isSymbolicLink()).toBe(true);
    expect(await fixture.read('victim.txt')).toBe('alpha');
  });
});
