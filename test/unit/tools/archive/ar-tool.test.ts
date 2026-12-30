import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { toolSupport as archiveToolSupport } from '@support/tools/archive/tool-support.js';
import { ArTool } from '@/tools/archive/ar-tool.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ShortNameArHeaderFormatter } from '@/tools/archive/ar/short-name-ar-header-formatter.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const MEMBER_FILE_MODE = 0o644;

const LONG_NAME = 'this-name-is-way-too-long-for-ar.txt';

const CORRUPT_HEADER_BYTES = 60;

const DEFAULT_GID = 0;

const DEFAULT_MTIME = 0;

const DEFAULT_UID = 0;

const ARCHIVE_MEMBER_COUNT = 4;

const CORRUPT_HEADER = 'x'.repeat(CORRUPT_HEADER_BYTES);

/**
 * Creates the library.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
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

/**
 * Handles the truncated archive operation.
 *
 * @returns The resulting value.
 */
const truncatedArchive = (): Buffer => {
  const member: ArchiveMember = {
    data: Buffer.from('abcde'),
    gid: DEFAULT_GID,
    mode: MEMBER_FILE_MODE,
    mtime: DEFAULT_MTIME,
    name: 'trunc.txt',
    uid: DEFAULT_UID,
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
    expect(listed.metadata).toEqual({ members: ARCHIVE_MEMBER_COUNT });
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
    const ar = archiveToolSupport.bind(fixture, new ArTool());
    await ar.invoke(archiveToolSupport.extractInput('lib.a', 'out'));
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/c.txt')).toBe('ccc');
    const selected = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
    });
    expect(selected.metadata).toEqual({ extracted: CollectionSizes.single });
    expect(await fixture.read('one/a.txt')).toBe('alpha\n');
    const empty = await fixture.invoke(new ArTool(), {
      archive: 'lib.a',
      directory: 'none',
      members: ['missing.txt'],
      mode: 'extract',
    });
    expect(empty.metadata).toEqual({ extracted: CollectionSizes.empty });
  });
});

it('rejects invalid ar create requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.write(LONG_NAME, 'x');
    await fixture.mkdir('dir');
    const ar = archiveToolSupport.bind(fixture, new ArTool());
    await ar.rejects(archiveToolSupport.createInput('bad.a'), 'invalid');
    await ar.rejects(archiveToolSupport.createInput('bad.a', { paths: [] }), 'invalid');
    await ar.rejects(archiveToolSupport.createInput('bad.a', { paths: [LONG_NAME] }), 'invalid');
    await ar.rejects(archiveToolSupport.createInput('bad.a', { paths: ['dir'] }), 'not-file');
  });
});

it('reports missing ar members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const ar = archiveToolSupport.bind(fixture, new ArTool());
    await ar.rejects(
      archiveToolSupport.createInput('bad.a', { paths: ['missing.txt'] }),
      'not-found',
    );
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
    const ar = archiveToolSupport.bind(fixture, new ArTool());
    await ar.rejects(archiveToolSupport.listInput('plain'), 'archive');
    await ar.rejects(archiveToolSupport.listInput('corrupt'), 'archive');
    await ar.rejects(archiveToolSupport.listInput('trunc.a'), 'archive');
  });
});
