import { expect, it } from 'vitest';
import { ChmodTool } from '@/tools/filesystem/modify/chmod-tool.js';
import { errorSupport } from '@support/error-support.js';
import { support as modeSupport } from '@support/fs/mode/support.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

const RESTRICTED_FILE_MODE = 0o600;

const USER_EXECUTABLE_FILE_MODE = 0o744;

const RECURSIVE_CHANGED_COUNT = 4;

it('changes octal modes with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const octal = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      mode: '600',
      paths: ['file.txt'],
      verbose: true,
    });
    expect(writeFixtureSupport.text(octal)).toBe("mode of 'file.txt' changed");
    expect(octal.metadata).toEqual({ changed: ['file.txt'] });
    expect(await writeFixtureSupport.mode(fixture, 'file.txt')).toBe(RESTRICTED_FILE_MODE);
  });
});

it('reports unchanged modes and symbolic changes', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await fixture.chmod('file.txt', RESTRICTED_FILE_MODE);
    const unchanged = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      changes: true,
      mode: '600',
      paths: ['file.txt'],
    });
    expect(unchanged.metadata).toEqual({ changed: [] });
    expect(writeFixtureSupport.text(unchanged)).toBe('');
    await fixture.chmod('file.txt', modeSupport.mode644);
    const symbolic = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      changes: true,
      mode: 'u+x',
      paths: ['file.txt'],
    });
    expect(symbolic.metadata).toEqual({ changed: ['file.txt'] });
    expect(await writeFixtureSupport.mode(fixture, 'file.txt')).toBe(USER_EXECUTABLE_FILE_MODE);
  });
});

it('applies recursive modes and skips symlinks by default', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.write('tree/sub/file.txt', 'x');
    await fixture.write('tree/symlink-file.txt', 'y');
    await fixture.link('tree/link', 'sub/file.txt');
    const recursive = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      mode: '755',
      paths: ['tree'],
      recursive: true,
    });
    expect(recursive.metadata.changed).toContain('tree');
    expect(recursive.metadata.changed).toHaveLength(RECURSIVE_CHANGED_COUNT);
  });
});

it('copies reference modes and supports no-dereference on files', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('ref.txt', 'r');
    await fixture.chmod('ref.txt', RESTRICTED_FILE_MODE);
    await fixture.write('target.txt', 't');
    const referenced = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      paths: ['target.txt'],
      reference: 'ref.txt',
    });
    expect(referenced.metadata).toEqual({ changed: ['target.txt'] });
    expect(await writeFixtureSupport.mode(fixture, 'target.txt')).toBe(RESTRICTED_FILE_MODE);
    const withoutFollow = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      mode: '644',
      noDereference: true,
      paths: ['target.txt'],
      recursive: true,
    });
    expect(withoutFollow.metadata).toEqual({ changed: ['target.txt'] });
  });
});

it('skips symlinks under no-dereference and requires mode or reference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (workspace): Promise<void> => {
    await workspace.write('target.txt', 't');
    await workspace.link('link', 'target.txt');
    const skipped = await writeFixtureSupport.invoke(new ChmodTool(), workspace, {
      mode: '600',
      noDereference: true,
      paths: ['link'],
      verbose: true,
    });
    expect(skipped.metadata).toEqual({ changed: [] });
    expect(writeFixtureSupport.text(skipped)).toBe('');
    expect(await writeFixtureSupport.mode(workspace, 'target.txt'))
      .not.toBe(RESTRICTED_FILE_MODE);
    await writeFixtureSupport.bind(workspace, new ChmodTool()).rejects({
      paths: ['target.txt'],
    }, 'invalid');
    await writeFixtureSupport.bind(workspace, new ChmodTool()).rejects({
      paths: ['target.txt'],
      reference: 'missing.txt',
    }, 'not-found');
  });
});

it('suppresses missing-path failures with silent mode', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      mode: '600',
      paths: ['missing.txt'],
      silent: true,
    });
    expect(result.metadata).toEqual({ changed: [] });
    expect(writeFixtureSupport.text(result)).toBe('');
  });
});

it('maps chmod failures with and without silent mode', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const silent = await writeFixtureSupport.invoke(new ChmodTool(), fixture, {
      mode: '600',
      paths: ['file.txt'],
      silent: true,
    });
    expect(silent.metadata).toEqual({ changed: ['file.txt'] });
    await writeFixtureSupport.bind(fixture, new ChmodTool()).rejects({
      mode: '600',
      paths: ['file.txt'],
    }, 'access');
  }, {
    runtimeOverrides: {
      chmod: errorSupport.failingFs('EACCES', 'chmod denied'),
    },
  });
});
