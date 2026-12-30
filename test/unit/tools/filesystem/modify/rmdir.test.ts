import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { RmdirTool } from '@/tools/filesystem/modify/rmdir-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('removes empty directories with verbose output', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha/beta');
    const leaf = await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
      paths: ['alpha/beta'],
      verbose: true,
    });
    expect(writeFixtureSupport.text(leaf)).toBe(
      "rmdir: removing directory, 'alpha/beta'",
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
    await writeFixtureSupport.bind(fixture, new RmdirTool()).rejects({ paths: ['full'] }, 'not-empty');
  });
});

it('refuses files and symlinks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await writeFixtureSupport.bind(fixture, new RmdirTool()).rejects({ paths: ['file.txt'] }, 'not-directory');
    await fixture.link('link', 'file.txt');
    await writeFixtureSupport.bind(fixture, new RmdirTool()).rejects({ paths: ['link'] }, 'not-directory');
  });
});

it('stops parent removal at non-empty parents', async (): Promise<void> => {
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
  });
});

it('removes empty parent chains beyond the sandbox root', async (): Promise<void> => {
  const outside: string = await fs.mkdtemp(path.join(os.tmpdir(), 'rmdir-outside-'));
  try {
    const leaf: string = path.join(outside, 'alpha/beta/gamma');
    await fs.mkdir(leaf, { recursive: true });
    await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
      await writeFixtureSupport.invoke(new RmdirTool(), fixture, {
        parents: true,
        paths: [leaf],
      });
    });
    await expect(fs.stat(outside)).rejects.toThrow();
  } finally {
    await fs.rm(outside, {
      force: true,
      recursive: true,
    });
  }
});

it('maps rmdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha');
    await writeFixtureSupport.bind(fixture, new RmdirTool()).rejects({ paths: ['alpha'] }, 'access');
  }, {
    runtimeOverrides: {
      rmdir: errorSupport.failingFs('EACCES', 'rmdir denied'),
    },
  });
});

it('maps parent rmdir failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('alpha/beta');
    await writeFixtureSupport.bind(fixture, new RmdirTool()).rejects({
      parents: true,
      paths: ['alpha/beta'],
    }, 'access');
  }, {
    runtimeOverrides: {
      /**
       * Handles the rmdir operation.
       *
       * @param target The target input.
       */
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
      /**
       * Handles the rmdir operation.
       *
       * @param entry The entry input.
       */
      rmdir: async (entry: string): Promise<void> => {
        await Promise.resolve();
        if (entry.endsWith('alpha')) {
          throw errorSupport.codedError('ENOENT', 'parent vanished');
        }
        await fs.rmdir(entry);
      },
    },
  });
});
