import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { RmTool } from '@/tools/rm-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('removes files with verbose reporting and metadata', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'a');
    await fixture.write('beta.txt', 'b');
    const verbose = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      paths: ['alpha.txt', 'beta.txt'],
      verbose: true,
    });
    expect(writeFixtureSupport.text(verbose)).toBe("removed 'alpha.txt'\nremoved 'beta.txt'");
    expect(verbose.metadata).toEqual({ removed: ['alpha.txt', 'beta.txt'] });
    expect(await fixture.exists('alpha.txt')).toBe(false);
  });
});

it('silences verbose output when verbose is false or omitted', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('quiet.txt', 'q');
    const quiet = await writeFixtureSupport.invoke(
      new RmTool(),
      fixture,
      { paths: ['quiet.txt'] },
    );
    expect(writeFixtureSupport.text(quiet)).toBe('');
    expect(quiet.metadata).toEqual({ removed: ['quiet.txt'] });
    await fixture.write('silent.txt', 's');
    const silent = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      paths: ['silent.txt'],
      verbose: false,
    });
    expect(writeFixtureSupport.text(silent)).toBe('');
  });
});

it('removes directories recursively, with dir, and leaves symlink targets intact', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    await fixture.write('tree/sub/file.txt', 'x');
    const nested = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      paths: ['tree'],
      recursive: true,
    });
    expect(nested.metadata).toEqual({ removed: ['tree'] });
    expect(await fixture.exists('tree')).toBe(false);
    await fixture.mkdir('empty');
    const empty = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      dir: true,
      paths: ['empty'],
    });
    expect(empty.metadata).toEqual({ removed: ['empty'] });
    await fixture.write('target.txt', 'keep');
    await fixture.link('link', 'target.txt');
    const linked = await writeFixtureSupport.invoke(
      new RmTool(),
      fixture,
      { paths: ['link'] },
    );
    expect(linked.metadata).toEqual({ removed: ['link'] });
    expect(await fixture.read('target.txt')).toBe('keep');
  });
});

it('refuses directories without recursive or dir and maps non-empty errors', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('dir');
    await fixture.write('dir/inside.txt', 'x');
    await expect(writeFixtureSupport.invoke(
      new RmTool(),
      fixture,
      { paths: ['dir'] },
    ))
      .rejects.toMatchObject({ code: 'not-file' });
    await expect(writeFixtureSupport.invoke(new RmTool(), fixture, {
      dir: true,
      paths: ['dir'],
    })).rejects.toMatchObject({ code: 'not-empty' });
    await expect(writeFixtureSupport.invoke(
      new RmTool(),
      fixture,
      { paths: ['missing.txt'] },
    ))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('handles force-missing targets', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const forced = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      force: true,
      paths: ['missing.txt'],
    });
    expect(forced.metadata).toEqual({ removed: [] });
  });
});

it('ignores missing strategy errors under force', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'a');
    const forced = await writeFixtureSupport.invoke(new RmTool(), fixture, {
      force: true,
      paths: ['alpha.txt'],
    });
    expect(forced.metadata).toEqual({ removed: [] });
  }, {
    runtimeOverrides: {
      unlink: errorSupport.failingFs('ENOENT', 'vanished'),
    },
  });
});

it('maps unlink errors to access failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'a');
    await expect(writeFixtureSupport.invoke(
      new RmTool(),
      fixture,
      { paths: ['alpha.txt'] },
    ))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      unlink: errorSupport.failingFs('EACCES', 'unlink denied'),
    },
  });
});

it('propagates sandbox resolution failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'a');
    await expect(writeFixtureSupport.invoke(new RmTool(), fixture, {
      force: true,
      paths: ['alpha.txt'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    sandboxOverrides: {
      resolveExisting: async (): Promise<never> => {
        await Promise.resolve();
        throw new FsError('denied', 'access');
      },
    },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new RmTool(), fixture, {
      force: true,
      paths: ['missing.txt'],
    })).rejects.toThrow('boom');
  }, {
    sandboxOverrides: {
      resolveExisting: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('boom');
      },
    },
  });
});
