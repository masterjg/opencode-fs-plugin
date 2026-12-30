import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FsError } from '@/core/errors/fs-error.js';
import { LnTool } from '@/tools/filesystem/create/ln-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('creates symbolic links with verbose reporting', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    const symbolic = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'beta',
      source: 'alpha.txt',
      symbolic: true,
      verbose: true,
    });
    expect(writeFixtureSupport.text(symbolic)).toContain("' created");
    expect(await fixture.readlink('beta')).toBe('alpha.txt');
    expect(symbolic.metadata).toEqual({ created: [`${fixture.root}/beta`] });
  });
});

it('creates relative, default-silent, quiet, and dangling symbolic links', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.mkdir('sub');
    const relative = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'sub/link',
      relative: true,
      source: 'alpha.txt',
      symbolic: true,
    });
    expect(await fixture.readlink('sub/link')).toBe('../alpha.txt');
    expect(writeFixtureSupport.text(relative)).toBe('');
    const quiet = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'quiet',
      source: 'alpha.txt',
      symbolic: true,
      verbose: false,
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
    expect(await fixture.readlink('quiet')).toBe('alpha.txt');
    const dangling = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'dangling',
      source: 'missing-target',
      symbolic: true,
    });
    expect(dangling.metadata).toEqual({ created: [`${fixture.root}/dangling`] });
  });
});

it('creates hard links and multiple links into a directory', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('beta.txt', 'beta');
    const hard = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'hard',
      source: 'alpha.txt',
    });
    expect(hard.metadata).toEqual({ created: [`${fixture.root}/hard`] });
    expect(await fixture.read('hard')).toBe('alpha');
    await fixture.mkdir('links');
    const multiple = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'links',
      sources: ['alpha.txt', 'beta.txt'],
      verbose: true,
    });
    expect(multiple.metadata).toEqual({
      created: [
        `${fixture.root}/links/alpha.txt`,
        `${fixture.root}/links/beta.txt`,
      ],
    });
    expect(writeFixtureSupport.text(multiple)).toContain('links/alpha.txt');
  });
});

it('hard-links symlinks themselves and follows symlinks by default', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 'target');
    await fixture.link('sym', 'target.txt');
    const linked = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'hard-sym',
      noDereference: true,
      source: 'sym',
    });
    expect(linked.metadata).toEqual({ created: [`${fixture.root}/hard-sym`] });
    expect((await fixture.lstat('hard-sym')).isSymbolicLink()).toBe(true);
    await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'hard-follow',
      source: 'sym',
    });
    expect((await fixture.lstat('hard-follow')).isSymbolicLink()).toBe(false);
  });
});

it('rejects invalid source sets', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new LnTool()).rejects({ destination: 'x' }, 'invalid');
    await writeFixtureSupport.bind(fixture, new LnTool()).rejects({
      destination: 'not-dir',
      sources: ['alpha', 'beta'],
    }, 'not-directory');
  });
});

it('replaces destinations with force and creates missing force destinations', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('dest.txt', 'old');
    const replaced = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'dest.txt',
      force: true,
      source: 'alpha.txt',
      symbolic: true,
    });
    expect(replaced.metadata).toEqual({ created: [`${fixture.root}/dest.txt`] });
    const newForce = await writeFixtureSupport.invoke(new LnTool(), fixture, {
      destination: 'new-force-link',
      force: true,
      source: 'alpha.txt',
      symbolic: true,
    });
    expect(newForce.metadata).toEqual({ created: [`${fixture.root}/new-force-link`] });
    await fixture.write('taken.txt', 'taken');
    await writeFixtureSupport.bind(fixture, new LnTool()).rejects({
      destination: 'taken.txt',
      source: 'alpha.txt',
    }, 'exists');
    await writeFixtureSupport.bind(fixture, new LnTool()).rejects({
      destination: 'missing-source-link',
      source: 'missing.txt',
    }, 'not-found');
  });
});

it('maps directory probe failures', async (): Promise<void> => {
  await writeFixtureSupport.rejectsInAlpha(
    new LnTool(),
    {
      destination: 'dest',
      source: 'alpha.txt',
    },
    'access',
    {
      runtimeOverrides: {
        lstat: errorSupport.failingFs('EACCES', 'lstat denied'),
      },
    },
  );
});

it('maps unlink and link failures', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.write('dest', 'old');
    await writeFixtureSupport.bind(fixture, new LnTool()).rejects({
      destination: 'dest',
      force: true,
      source: 'alpha.txt',
      symbolic: true,
    }, 'access');
  }, {
    runtimeOverrides: {
      unlink: errorSupport.failingFs('EACCES', 'unlink denied'),
    },
  });
  await writeFixtureSupport.rejectsInAlpha(
    new LnTool(),
    {
      destination: 'dest',
      source: 'alpha.txt',
      symbolic: true,
    },
    'io',
    {
      runtimeOverrides: {
        symlink: errorSupport.failingFs('EIO', 'symlink failed'),
      },
    },
  );
});

it('propagates sandbox resolution failures', async (): Promise<void> => {
  await writeFixtureSupport.rejectsInAlpha(
    new LnTool(),
    {
      destination: 'link',
      source: 'alpha.txt',
    },
    'access',
    {
      sandboxOverrides: {
        /**
         * Resolves the for create.
         */
        resolveForCreate: async (): Promise<never> => {
          await Promise.resolve();
          throw new FsError('ln denied', 'access');
        },
      },
    },
  );
});
