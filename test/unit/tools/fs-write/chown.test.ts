import { expect, it } from 'vitest';
import { ChownTool } from '@/tools/chown-tool.js';
import { errorSupport } from '@support/error-support.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('changes ownership by numeric and named ids', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    const owner = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      paths: ['file.txt'],
      uid: stats.uid,
    });
    expect(owner.metadata).toEqual({
      changed: ONE,
      gid: null,
      uid: stats.uid,
    });
    const group = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: stats.gid,
      paths: ['file.txt'],
    });
    expect(group.metadata).toEqual({
      changed: ONE,
      gid: stats.gid,
      uid: null,
    });
  });
});

it('resolves numeric names and group-only requests', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    const named = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      group: String(stats.gid),
      paths: ['file.txt'],
      user: String(stats.uid),
    });
    expect(named.metadata).toEqual({
      changed: ONE,
      gid: stats.gid,
      uid: stats.uid,
    });
  });
});

it('walks recursive directories skipping symlinks by default', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.write('tree/sub/file.txt', 'x');
    await fixture.write('tree/symlink-file.txt', 'y');
    await fixture.link('tree/link', 'sub/file.txt');
    const ids = await fixture.stat('tree');
    const recursive = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: ids.gid,
      paths: ['tree'],
      recursive: true,
      uid: ids.uid,
    });
    expect(recursive.metadata).toEqual({
      changed: FOUR,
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
      changed: ONE,
      gid: ids.gid,
      uid: ids.uid,
    });
    const direct = await writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: ids.gid,
      noDereference: true,
      paths: ['target.txt'],
      uid: ids.uid,
    });
    expect(direct.metadata.changed).toBe(ONE);
  });
});

it('rejects invalid ownership combinations and missing paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    await expect(writeFixtureSupport.invoke(new ChownTool(), fixture, {
      paths: ['file.txt'],
      uid: stats.uid,
      user: 'root',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new ChownTool(), fixture, {
      gid: stats.gid,
      group: 'root',
      paths: ['file.txt'],
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(
      new ChownTool(),
      fixture,
      { paths: ['file.txt'] },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new ChownTool(), fixture, {
      paths: ['missing.txt'],
      uid: stats.uid,
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('maps ownership and lchown syscall failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const stats = await fixture.stat('file.txt');
    await expect(writeFixtureSupport.invoke(new ChownTool(), fixture, {
      paths: ['file.txt'],
      uid: stats.uid,
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      chown: errorSupport.failingFs('EACCES', 'chown denied'),
    },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.link('link', 'file.txt');
    const stats = await fixture.stat('file.txt');
    await expect(writeFixtureSupport.invoke(new ChownTool(), fixture, {
      noDereference: true,
      paths: ['link'],
      uid: stats.uid,
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      lchown: errorSupport.failingFs('EACCES', 'lchown denied'),
    },
  });
});
