import { expect, it } from 'vitest';
import { MvTool } from '@/tools/mv-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { TWO } from '@/core/support/numbers/two.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OLD_EPOCH_MS = 1_000_000;
const NEW_EPOCH_MS = 2_000_000;
const OLD_DATE = new Date(OLD_EPOCH_MS);
const NEW_DATE = new Date(NEW_EPOCH_MS);

it('moves files into nested paths with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const nested = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'nested/out.txt',
      source: 'alpha.txt',
      verbose: true,
    });
    expect(writeFixtureSupport.text(nested)).toBe(`'alpha.txt' -> '${fixture.root}/nested/out.txt'`);
    expect(nested.metadata).toEqual({ moved: ONE });
    expect(await fixture.exists('alpha.txt')).toBe(false);
    expect(await fixture.read('nested/out.txt')).toBe('alpha');
  });
});

it('moves single and multiple sources into a directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('folder');
    await fixture.write('alpha.txt', 'alpha');
    const single = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'folder',
      source: 'alpha.txt',
    });
    expect(single.metadata).toEqual({ moved: ONE });
    expect(await fixture.read('folder/alpha.txt')).toBe('alpha');
    await fixture.write('beta.txt', 'beta');
    await fixture.write('gamma.txt', 'gamma');
    const multiple = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'folder',
      sources: ['beta.txt', 'gamma.txt'],
    });
    expect(multiple.metadata).toEqual({ moved: TWO });
    expect(await fixture.read('folder/beta.txt')).toBe('beta');
    expect(await fixture.read('folder/gamma.txt')).toBe('gamma');
  });
});

it('skips existing destinations under no-clobber', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('existing.txt', 'old');
    const skipped = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'existing.txt',
      noClobber: true,
      source: 'alpha.txt',
    });
    expect(skipped.metadata).toEqual({ moved: ZERO });
    expect(await fixture.read('existing.txt')).toBe('old');
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  });
});

it('skips update moves when the destination is newer', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('existing.txt', 'old');
    await fixture.utimes(
      'alpha.txt',
      OLD_DATE,
      OLD_DATE,
    );
    await fixture.utimes(
      'existing.txt',
      NEW_DATE,
      NEW_DATE,
    );
    const skipped = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'existing.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(skipped.metadata).toEqual({ moved: ZERO });
    expect(await fixture.read('existing.txt')).toBe('old');
  });
});

it('moves update targets when the source is newer', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('existing.txt', 'old');
    await fixture.utimes(
      'existing.txt',
      OLD_DATE,
      OLD_DATE,
    );
    await fixture.utimes(
      'alpha.txt',
      NEW_DATE,
      NEW_DATE,
    );
    const updated = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'existing.txt',
      source: 'alpha.txt',
      update: true,
    });
    expect(updated.metadata).toEqual({ moved: ONE });
    expect(await fixture.read('existing.txt')).toBe('alpha');
  });
});

it('filters verbose output to moved paths and silences non-verbose runs', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('beta.txt', 'beta');
    await fixture.mkdir('dest');
    await fixture.write('dest/beta.txt', 'old-beta');
    const partial = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'dest',
      noClobber: true,
      sources: ['beta.txt', 'alpha.txt'],
      verbose: true,
    });
    expect(partial.metadata).toEqual({ moved: ONE });
    expect(writeFixtureSupport.text(partial)).toBe(`'alpha.txt' -> '${fixture.root}/dest/alpha.txt'`);
    const quiet = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'quiet.txt',
      source: 'dest/beta.txt',
      verbose: false,
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
  });
});

it('replaces existing files and moves dangling symlink sources', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.write('replaced.txt', 'replaced');
    await fixture.link('dangling', 'missing-target');
    const replaced = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'replaced.txt',
      source: 'alpha.txt',
    });
    expect(replaced.metadata).toEqual({ moved: ONE });
    expect(await fixture.read('replaced.txt')).toBe('alpha');
    const dangling = await writeFixtureSupport.invoke(new MvTool(), fixture, {
      destination: 'replaced.txt',
      source: 'dangling',
    });
    expect(dangling.metadata).toEqual({ moved: ONE });
    expect((await fixture.lstat('replaced.txt')).isSymbolicLink()).toBe(true);
  });
});
