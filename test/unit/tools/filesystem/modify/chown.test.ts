import { expect, it } from 'vitest';
import { ChownTool } from '@/tools/filesystem/modify/chown-tool.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const RECURSIVE_CHANGED_COUNT = 4;

it('changes ownership by numeric and named ids', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    const owner = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      paths: ['file.txt'],
      uid: stats.uid,
    });
    expect(owner.metadata).toEqual({
      changed: CollectionSizes.single,
      gid: null,
      uid: stats.uid,
    });
    const group = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: stats.gid,
      paths: ['file.txt'],
    });
    expect(group.metadata).toEqual({
      changed: CollectionSizes.single,
      gid: stats.gid,
      uid: null,
    });
  });
});

it('resolves numeric names and group-only requests', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const stored = await fixture.write('file.txt', 'x');
    expect(stored).toBe(`${fixture.root}/file.txt`);
    const stats = await fixture.stat('file.txt');
    const named = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      group: String(stats.gid),
      paths: ['file.txt'],
      user: String(stats.uid),
    });
    expect(named.metadata).toEqual({
      changed: CollectionSizes.single,
      gid: stats.gid,
      uid: stats.uid,
    });
  });
});

it('walks recursive directories skipping symlinks by default', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.link('tree/link', 'sub/file.txt');
    await fixture.write('tree/sub/file.txt', 'x');
    await fixture.write('tree/symlink-file.txt', 'y');
    const ids = await fixture.stat('tree');
    const recursive = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: ids.gid,
      paths: ['tree'],
      recursive: true,
      uid: ids.uid,
    });
    expect(recursive.metadata).toEqual({
      changed: RECURSIVE_CHANGED_COUNT,
      gid: ids.gid,
      uid: ids.uid,
    });
  });
});

it('handles no-dereference symlinks and regular files', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await fixture.link('link', 'target.txt');
    const ids = await fixture.stat('target.txt');
    const linked = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: ids.gid,
      noDereference: true,
      paths: ['link'],
      uid: ids.uid,
    });
    expect(linked.metadata).toEqual({
      changed: CollectionSizes.single,
      gid: ids.gid,
      uid: ids.uid,
    });
    const direct = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: ids.gid,
      noDereference: true,
      paths: ['target.txt'],
      uid: ids.uid,
    });
    expect(direct.metadata.changed).toBe(CollectionSizes.single);
  });
});

it('rejects invalid ownership combinations and missing paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const tool = writeFixtureSupport.bind(fixture, new ChownTool());
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    await tool.rejects({
      paths: ['file.txt'],
      uid: stats.uid,
      user: 'root',
    }, 'invalid');
    await tool.rejects({
      gid: stats.gid,
      group: 'root',
      paths: ['file.txt'],
    }, 'invalid');
    await tool.rejects({ paths: ['file.txt'] }, 'invalid');
    await tool.rejects({
      paths: ['missing.txt'],
      uid: stats.uid,
    }, 'not-found');
  });
});

it('maps ownership and lchown syscall failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const chown = writeFixtureSupport.bind(fixture, new ChownTool());
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    await chown.rejects({
      paths: ['file.txt'],
      uid: stats.uid,
    }, 'access');
  }, {
    runtimeOverrides: {
      chown: errorSupport.failingFs('EACCES', 'chown denied'),
    },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.link('link', 'file.txt');
    const stats = await fixture.stat('file.txt');
    await writeFixtureSupport.bind(fixture, new ChownTool()).rejects({
      noDereference: true,
      paths: ['link'],
      uid: stats.uid,
    }, 'access');
  }, {
    runtimeOverrides: {
      lchown: errorSupport.failingFs('EACCES', 'lchown denied'),
    },
  });
});
