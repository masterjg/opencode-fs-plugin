import * as path from 'node:path';
import { expect, it } from 'vitest';
import { archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { CpioTool } from '@/tools/cpio-tool.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';

it('creates and lists cpio trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub.txt', 'beta\n');
    await fixture.link('dir/link', 'sub.txt');
    const created = await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      mode: 'create',
      paths: ['a.txt', 'dir'],
      verbose: true,
    });
    expect(fixture.text(created)).toContain('a.txt');
    expect(created.metadata).toMatchObject({ archive: 'out.cpio', members: FOUR });
    const listed = await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      mode: 'list',
    });
    expect(fixture.text(listed)).toContain('dir/sub.txt');
  });
});

it('filters cpio list members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub.txt', 'beta\n');
    await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      mode: 'create',
      paths: ['a.txt', 'dir'],
    });
    const filtered = await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      members: ['a.txt'],
      mode: 'list',
    });
    expect(fixture.text(filtered)).toBe('a.txt\n');
    expect(filtered.metadata).toMatchObject({ archive: 'out.cpio', members: ONE });
    const none = await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      members: ['missing'],
      mode: 'list',
    });
    expect(fixture.text(none)).toBe('\n');
  });
});

it('extracts cpio trees with links', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write('dir/sub.txt', 'beta\n');
    await fixture.link('dir/link', 'sub.txt');
    await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      mode: 'create',
      paths: ['a.txt', 'dir'],
    });
    await fixture.invoke(new CpioTool(), {
      archive: 'out.cpio',
      directory: 'out',
      mode: 'extract',
    });
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/dir/sub.txt')).toBe('beta\n');
    expect(await fixture.readlink('out/dir/link')).toBe('sub.txt');
  });
});

it('extracts selected verbose cpio members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new CpioTool(), {
      archive: 'one.cpio',
      mode: 'create',
      paths: ['a.txt'],
    });
    const selected = await fixture.invoke(new CpioTool(), {
      archive: 'one.cpio',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
      verbose: true,
    });
    expect(fixture.text(selected)).toBe('a.txt\n');
    expect(selected.metadata).toMatchObject({ extracted: ONE });
    expect(await fixture.read('one/a.txt')).toBe('alpha\n');
  });
});

it('creates cpio archives relative to a base directory', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('base/inner.txt', 'inner\n');
    const based = await fixture.invoke(new CpioTool(), {
      archive: 'base.cpio',
      directory: 'base',
      mode: 'create',
      paths: ['base/inner.txt'],
    });
    expect(based.metadata).toMatchObject({ archive: 'base.cpio', members: ONE });
  });
});

it('creates cpio archives from inline input', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const stream = await fixture.invoke(new CpioTool(), {
      archive: 'stream.cpio',
      input: 'hello',
      member: 'hello.txt',
      mode: 'create',
      verbose: true,
    });
    expect(fixture.text(stream)).toBe('hello.txt\n');
    const listed = await fixture.invoke(new CpioTool(), {
      archive: 'stream.cpio',
      mode: 'list',
    });
    expect(fixture.text(listed)).toBe('hello.txt\n');
    const defaulted = await fixture.invoke(new CpioTool(), {
      archive: 'default.cpio',
      input: 'stdin',
      mode: 'create',
      paths: [],
    });
    expect(defaulted.metadata).toMatchObject({ archive: 'default.cpio', members: ONE });
  });
});

it('rejects invalid cpio create requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new CpioTool(), {
      archive: 'bad.cpio',
      input: 'x',
      member: '../evil',
      mode: 'create',
    })).rejects.toMatchObject({ code: 'archive' });
    await expect(fixture.invoke(new CpioTool(), {
      archive: 'bad.cpio',
      mode: 'create',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('reports missing, corrupt, and trailing cpio data', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new CpioTool(), {
      archive: 'missing.cpio',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'not-found' });
    await fixture.write('garbage.cpio', 'garbage');
    await expect(fixture.invoke(new CpioTool(), {
      archive: 'garbage.cpio',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'archive' });
    const stream = await fixture.invoke(new CpioTool(), {
      archive: 'stream.cpio',
      input: 'hello',
      mode: 'create',
    });
    expect(fixture.text(stream)).toBe('');
    const bytes = await fixture.readBytes('stream.cpio');
    await fixture.runtime.fs.writeFile(
      path.join(fixture.root, 'trail.cpio'),
      Buffer.concat([bytes, Buffer.from([ONE])]),
    );
    await expect(fixture.invoke(new CpioTool(), {
      archive: 'trail.cpio',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'archive' });
  });
});
