import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { MkdirTool } from '@/tools/mkdir-tool.js';
import { modeSupport } from '@support/fs/mode-support.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('creates directories with modes and verbose summaries', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const single = await writeFixtureSupport.invoke(new MkdirTool(), fixture, {
      mode: '755',
      parents: true,
      path: 'alpha/beta',
      verbose: true,
    });
    expect(writeFixtureSupport.text(single)).toBe('Directory created: alpha/beta\n');
    expect(single.metadata).toEqual({
      created: true,
      mode: modeSupport.mode755,
      path: 'alpha/beta',
      paths: ['alpha/beta'],
    });
    expect(await fixture.exists('alpha/beta')).toBe(true);
  });
});

it('reports existing directories and creates multiple paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha');
    const existing = await writeFixtureSupport.invoke(new MkdirTool(), fixture, {
      parents: true,
      paths: ['alpha', 'second'],
      verbose: true,
    });
    expect(writeFixtureSupport.text(existing)).toBe(
      'Directory already exists (no-op): alpha\nDirectory created: second\n',
    );
    expect(existing.metadata).toEqual({
      created: true,
      mode: null,
      paths: ['alpha', 'second'],
    });
    const silent = await writeFixtureSupport.invoke(
      new MkdirTool(),
      fixture,
      { path: 'solo' },
    );
    expect(writeFixtureSupport.text(silent)).toBe('');
    expect(silent.metadata).toEqual({
      created: true,
      mode: null,
      path: 'solo',
      paths: ['solo'],
    });
  });
});

it('rejects existing files and conflicting paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.mkdir('exists');
    await expect(writeFixtureSupport.invoke(
      new MkdirTool(),
      fixture,
      { paths: ['exists'] },
    ))
      .rejects.toMatchObject({ code: 'exists' });
    await expect(writeFixtureSupport.invoke(
      new MkdirTool(),
      fixture,
      { paths: ['file.txt'] },
    ))
      .rejects.toMatchObject({ code: 'exists' });
    await expect(writeFixtureSupport.invoke(new MkdirTool(), fixture, {
      path: 'a',
      paths: ['b'],
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(
      new MkdirTool(),
      fixture,
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('maps lstat failures during path checks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new MkdirTool(), fixture, {
      parents: true,
      paths: ['nested'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      lstat: errorSupport.failingFs('EACCES', 'lstat denied'),
    },
  });
});

it('maps mkdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new MkdirTool(), fixture, {
      parents: true,
      paths: ['nested'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      mkdir: errorSupport.failingFs('EACCES', 'mkdir denied'),
    },
  });
});
