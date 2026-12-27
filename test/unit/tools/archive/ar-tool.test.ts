import * as path from 'node:path';
import { type ArchiveFixture, archiveFixtureSupport } from '@support/tools/archive/archive-fixture-support.js';
import { expect, it } from 'vitest';
import type { ArMember } from '@/tools/ar/ar-member.js';
import { ArTool } from '@/tools/ar-tool.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ShortNameArHeaderFormatter } from '@/tools/ar/format-ar-header.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OCTAL_644 = 0o644;
const LONG_NAME = 'this-name-is-way-too-long-for-ar.txt';
const CORRUPT_HEADER = 'x'.repeat(SIXTY);

const createLibrary = async (fixture: ArchiveFixture): Promise<ToolResult> => {
  await fixture.write('a.txt', 'alpha\n');
  await fixture.write('b.txt', 'beta');
  await fixture.write('odd.txt', 'x');
  await fixture.write('nested/c.txt', 'ccc');
  return await fixture.invoke(new ArTool(), {
    archive: 'lib.a',
    mode: 'create',
    paths: [
      'a.txt',
      'b.txt',
      'odd.txt',
      'nested/c.txt',
    ],
  });
};

const truncatedArchive = (): Buffer => {
  const member: ArMember = {
    data: Buffer.from('abcde'),
    gid: ZERO,
    mode: OCTAL_644,
    mtime: ZERO,
    name: 'trunc.txt',
    uid: ZERO,
  };
  const header = new ShortNameArHeaderFormatter().format(member);
  return Buffer.concat([
    Buffer.from('!<arch>\n', 'ascii'),
    Buffer.from(header, 'ascii'),
    Buffer.from('ab', 'ascii'),
  ]);
};

it('creates ar archives with member metadata', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const created = await createLibrary(fixture);
    expect(created.metadata.archive).toBe('lib.a');
    expect(created.metadata.members).toEqual([
      'a.txt',
      'b.txt',
      'odd.txt',
      'c.txt',
    ]);
  });
});

it('lists and filters ar members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await createLibrary(fixture);
    const listed = await fixture.invoke(new ArTool(), { archive: 'lib.a', mode: 'list' });
    expect(fixture.text(listed)).toBe('a.txt\nb.txt\nodd.txt\nc.txt\n');
    expect(listed.metadata).toEqual({ members: FOUR });
    const filtered = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      members: ['b.txt'],
      mode: 'list',
    });
    expect(fixture.text(filtered)).toBe('b.txt\n');
    const none = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      members: ['missing.txt'],
      mode: 'list',
    });
    expect(fixture.text(none)).toBe('');
  });
});

it('extracts ar members with selection', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await createLibrary(fixture);
    await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      directory: 'out',
      mode: 'extract',
    });
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/c.txt')).toBe('ccc');
    const selected = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
    });
    expect(selected.metadata).toEqual({ extracted: ONE });
    expect(await fixture.read('one/a.txt')).toBe('alpha\n');
    const empty = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      directory: 'none',
      members: ['missing.txt'],
      mode: 'extract',
    });
    expect(empty.metadata).toEqual({ extracted: ZERO });
  });
});

it('rejects invalid ar create requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write(LONG_NAME, 'x');
    await fixture.mkdir('dir');
    await expect(fixture.invoke(new ArTool(), {
      archive: 'bad.a',
      mode: 'create',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new ArTool(), {
      archive: 'bad.a',
      mode: 'create',
      paths: [],
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new ArTool(), {
      archive: 'bad.a',
      mode: 'create',
      paths: [LONG_NAME],
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new ArTool(), {
      archive: 'bad.a',
      mode: 'create',
      paths: ['dir'],
    })).rejects.toMatchObject({ code: 'not-file' });
  });
});

it('reports missing ar members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke(new ArTool(), {
      archive: 'bad.a',
      mode: 'create',
      paths: ['missing.txt'],
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('rejects corrupt ar archives', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('plain', 'not ar');
    await fixture.write('corrupt', `!<arch>\n${CORRUPT_HEADER}`);
    await fixture.runtime.fs.writeFile(
      path.join(fixture.root, 'trunc.a'),
      truncatedArchive(),
    );
    await expect(fixture.invoke(new ArTool(), {
      archive: 'plain',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'archive' });
    await expect(fixture.invoke(new ArTool(), {
      archive: 'corrupt',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'archive' });
    await expect(fixture.invoke(new ArTool(), {
      archive: 'trunc.a',
      mode: 'list',
    })).rejects.toMatchObject({ code: 'archive' });
  });
});
