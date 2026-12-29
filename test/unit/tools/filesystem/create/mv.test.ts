import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { MvTool } from '@/tools/filesystem/create/mv-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';
import { toolSupport as writeToolSupport } from '@support/tools/filesystem/write/tool-support.js';

const MOVED_PAIR_COUNT = 2;

it('moves files into nested paths with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    const nested = await writeToolSupport.bind(fixture, new MvTool()).invoke({
      destination: 'nested/out.txt',
      source: 'alpha.txt',
      verbose: true,
    });
    expect(writeFixtureSupport.text(nested)).toBe(`'alpha.txt' -> '${fixture.root}/nested/out.txt'`);
    expect(nested.metadata).toEqual({ moved: CollectionSizes.single });
    expect(await fixture.exists('alpha.txt')).toBe(false);
    expect(await fixture.read('nested/out.txt')).toBe('alpha');
  });
});

it('moves single and multiple sources into a directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('alpha.txt', 'alpha');
    const mv = writeToolSupport.bind(fixture, new MvTool());
    const single = await mv.invoke({
      destination: 'folder',
      source: 'alpha.txt',
    });
    expect(single.metadata).toEqual({ moved: CollectionSizes.single });
    expect(await fixture.read('folder/alpha.txt')).toBe('alpha');
    await fixture.write('beta.txt', 'beta');
    await fixture.write('gamma.txt', 'gamma');
    const multiple = await mv.invoke({
      destination: 'folder',
      sources: ['beta.txt', 'gamma.txt'],
    });
    expect(multiple.metadata).toEqual({ moved: MOVED_PAIR_COUNT });
    expect(await fixture.read('folder/beta.txt')).toBe('beta');
    expect(await fixture.read('folder/gamma.txt')).toBe('gamma');
  });
});

it('skips existing destinations under no-clobber', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('existing.txt', 'old');
    const skipped = await writeToolSupport.bind(fixture, new MvTool()).invoke({
      destination: 'existing.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(skipped.metadata).toEqual({ moved: CollectionSizes.empty });
    expect(await fixture.read('existing.txt')).toBe('old');
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  });
});

it.each([false, true])('handles update moves when sourceNewer is %s', async (sourceNewer: boolean): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedUpdatePair(fixture, {
      destination: 'existing.txt',
      sourceNewer,
    });
    const result = await writeToolSupport.bind(fixture, new MvTool()).invoke({
      destination: 'existing.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(result.metadata).toEqual({
      moved: sourceNewer ? CollectionSizes.single : CollectionSizes.empty,
    });
    expect(await fixture.read('existing.txt')).toBe(sourceNewer ? 'alpha' : 'old-content');
  });
});

it('filters verbose output to moved paths and silences non-verbose runs', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedAlphaBetaDest(fixture);
    await fixture.write('dest/beta.txt', 'old-beta');
    const mv = writeToolSupport.bind(fixture, new MvTool());
    const partial = await mv.invoke({
      destination: 'dest',
      noClobber: true,
      sources: ['beta.txt', 'alpha.txt'],
      verbose: true,
    });
    expect(partial.metadata).toEqual({ moved: CollectionSizes.single });
    expect(writeFixtureSupport.text(partial)).toBe(`'alpha.txt' -> '${fixture.root}/dest/alpha.txt'`);
    const quiet = await mv.invoke({
      destination: 'quiet.txt',
      source: 'dest/beta.txt',
      verbose: false,
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
  });
});

it('replaces existing files and moves dangling symlink sources', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('replaced.txt', 'replaced');
    await fixture.link('dangling', 'missing-target');
    const mv = writeToolSupport.bind(fixture, new MvTool());
    const replaced = await mv.invoke({
      destination: 'replaced.txt',
      source: 'alpha.txt',
    });
    expect(replaced.metadata).toEqual({ moved: CollectionSizes.single });
    expect(await fixture.read('replaced.txt')).toBe('alpha');
    const dangling = await mv.invoke({
      destination: 'replaced.txt',
      source: 'dangling',
    });
    expect(dangling.metadata).toEqual({ moved: CollectionSizes.single });
    expect((await fixture.lstat('replaced.txt')).isSymbolicLink()).toBe(true);
  });
});
