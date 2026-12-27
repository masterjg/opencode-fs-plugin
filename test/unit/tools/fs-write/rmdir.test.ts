import * as fs from 'node:fs/promises';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { RmdirTool } from '@/tools/rmdir-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('removes empty directories with verbose output', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha/beta');
    const leaf = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      paths: ['alpha/beta'],
      verbose: true,
    });
    expect(writeFixtureSupport.text(leaf)).toBe(
      "rmdir: removing directory, 'alpha/beta'\nDirectory removed: alpha/beta",
    );
    expect(leaf.metadata).toEqual({ removed: ['alpha/beta'] });
  });
});

it('removes empty parent chains in verbose and quiet modes', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('gamma/delta');
    const parents = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['gamma/delta'],
      verbose: true,
    });
    expect(parents.metadata).toEqual({ removed: ['gamma/delta', 'gamma'] });
    expect(await fixture.exists('gamma')).toBe(false);
    await fixture.mkdir('quiet/child');
    const quiet = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['quiet/child'],
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
    expect(quiet.metadata).toEqual({ removed: ['quiet/child', 'quiet'] });
  });
});

it('ignores non-empty directories', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('full');
    await fixture.write('full/inside.txt', 'x');
    const ignored = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      ignoreNonEmpty: true,
      paths: ['full'],
    });
    expect(writeFixtureSupport.text(ignored)).toBe("rmdir: ignoring non-empty directory 'full'");
    expect(ignored.metadata).toEqual({ removed: [] });
    await expect(writeFixtureSupport.invoke(
      new RmdirTool(),
      fixture,
      { paths: ['full'] },
    ))
      .rejects.toMatchObject({ code: 'not-empty' });
  });
});

it('refuses files and symlinks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await expect(writeFixtureSupport.invoke(
      new RmdirTool(),
      fixture,
      { paths: ['file.txt'] },
    ))
      .rejects.toMatchObject({ code: 'not-directory' });
    await fixture.link('link', 'file.txt');
    await expect(writeFixtureSupport.invoke(
      new RmdirTool(),
      fixture,
      { paths: ['link'] },
    ))
      .rejects.toMatchObject({ code: 'not-directory' });
  });
});

it('stops parent removal at non-empty or out-of-sandbox parents', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('parent/child');
    await fixture.write('parent/sibling.txt', 'x');
    const stopped = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['parent/child'],
      verbose: true,
    });
    expect(stopped.metadata).toEqual({ removed: ['parent/child'] });
    expect(writeFixtureSupport.text(stopped)).toContain("rmdir: removing directory, 'parent/child'");
    await fixture.mkdir('outside/child');
    const skipped = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['outside/child'],
    });
    expect(skipped.metadata).toEqual({ removed: ['outside/child'] });
  }, {
    sandboxOverrides: {
      isWithin: (candidate: string): boolean => candidate.includes('outside/child'),
    },
  });
});

it('maps rmdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha');
    await expect(writeFixtureSupport.invoke(
      new RmdirTool(),
      fixture,
      { paths: ['alpha'] },
    ))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      rmdir: errorSupport.failingFs('EACCES', 'rmdir denied'),
    },
  });
});

it('maps parent rmdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha/beta');
    await expect(writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['alpha/beta'],
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      rmdir: async (target: string): Promise<void> => {
        await Promise.resolve();
        if (target.endsWith('alpha')) {
          throw errorSupport.codedError('EACCES', 'parent denied');
        }
        await fs.rmdir(target);
      },
    },
  });
});

it('stops when a parent vanishes before removal', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha/beta');
    const outcome = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      parents: true,
      paths: ['alpha/beta'],
    });
    expect(outcome.metadata).toEqual({ removed: ['alpha/beta'] });
  }, {
    runtimeOverrides: {
      rmdir: async (target: string): Promise<void> => {
        await Promise.resolve();
        if (target.endsWith('alpha')) {
          throw errorSupport.codedError('ENOENT', 'parent vanished');
        }
        await fs.rmdir(target);
      },
    },
  });
});
