import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { MkdirTool } from '@/tools/filesystem/create/mkdir-tool.js';
import { support as modeSupport } from '@support/fs/mode/support.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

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
    await writeFixtureSupport.bind(fixture, new MkdirTool()).rejects({ paths: ['exists'] }, 'exists');
    await writeFixtureSupport.bind(fixture, new MkdirTool()).rejects({ paths: ['file.txt'] }, 'exists');
    await writeFixtureSupport.bind(fixture, new MkdirTool()).rejects({
      path: 'a',
      paths: ['b'],
    }, 'invalid');
    await writeFixtureSupport.bind(fixture, new MkdirTool()).rejects({}, 'invalid');
  });
});

it('maps lstat failures during path checks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new MkdirTool()).rejects({
      parents: true,
      paths: ['nested'],
    }, 'access');
  }, {
    runtimeOverrides: {
      lstat: errorSupport.failingFs('EACCES', 'lstat denied'),
    },
  });
});

it('maps mkdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (workspace): Promise<void> => {
    const tool = new MkdirTool();
    await writeFixtureSupport.bind(workspace, tool).rejects({
      parents: true,
      paths: ['nested'],
    }, 'access');
  }, {
    runtimeOverrides: {
      mkdir: errorSupport.failingFs('EACCES', 'mkdir denied'),
    },
  });
});
