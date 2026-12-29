import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { DuTool } from '@/tools/filesystem/inspect/du-tool.js';
import { errorSupport } from '@support/error-support.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const BLOCK_BYTES = 512;
const TREE_ROW_COUNT = 2;
const EMPTY_TOTAL_BYTES = 0;
const HARDLINK_PAIR_COUNT = 2;
const DEPTH_LIMITED_ROW_COUNT = 2;
const ROOT_MAX_DEPTH = 0;

it('exposes du tool metadata', (): void => {
  toolMetadataSupport.assert(
    new DuTool(),
    'du',
    false,
    false,
  );
});

it('summarizes human-readable usage for a directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/a.txt', 'alpha');
    const file = await fixture.runtime.fs.stat(path.join(fixture.root, 'tree/a.txt'));
    const dir = await fixture.runtime.fs.stat(path.join(fixture.root, 'tree'));
    const total = (file.blocks + dir.blocks) * BLOCK_BYTES;
    const human = new UnicodeTextUtilities(new NamedRegexGroups()).humanSize(total);
    const result = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      human: true,
      paths: ['tree'],
      summarize: true,
    });
    expect(writeFixtureSupport.text(result)).toBe(`${human}\ttree\n`);
    expect(result.metadata).toEqual({ total });
    expect(result.exitCode).toBe(ExitCodes.success);
  });
});

it('reports directory rows and defaults to the current directory', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/sub/file.txt', 'x');
    const tree = await writeFixtureSupport.invoke(
      new DuTool(),
      fixture,
      { paths: ['tree'] },
    );
    const lines = writeFixtureSupport.text(tree).trim()
      .split('\n');
    expect(lines).toHaveLength(TREE_ROW_COUNT);
    expect(lines.at(SequenceIndexes.previous)?.endsWith('\ttree')).toBe(true);
    const defaulted = await writeFixtureSupport.invoke(
      new DuTool(),
      fixture,
      {},
    );
    expect(writeFixtureSupport.text(defaulted)).toContain('\t.\n');
  });
});

it('prints nothing for empty paths and honors the grand total', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const empty = await writeFixtureSupport.invoke(
      new DuTool(),
      fixture,
      { paths: [] },
    );
    expect(writeFixtureSupport.text(empty)).toBe('');
    expect(empty.metadata).toEqual({ total: EMPTY_TOTAL_BYTES });
    const total = await writeFixtureSupport.invoke(
      new DuTool(),
      fixture,
      { paths: [], total: true },
    );
    expect(writeFixtureSupport.text(total)).toBe('0\ttotal\n');
  });
});

it('reports file roots and counts hard links once', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/a.txt', 'alpha');
    const source = path.join(fixture.root, 'tree/a.txt');
    await fixture.runtime.fs.link(source, path.join(fixture.root, 'tree/hard.txt'));
    const file = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      follow: true,
      paths: ['tree/a.txt'],
    });
    const fileLines = writeFixtureSupport.text(file).trim()
      .split('\n');
    expect(fileLines).toHaveLength(CollectionSizes.single);
    expect(writeFixtureSupport.text(file)).toContain('\ttree/a.txt\n');
    const listed = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      all: true,
      paths: ['tree'],
    });
    const lines = writeFixtureSupport.text(listed).trim()
      .split('\n');
    const fileRows = lines.filter(
      (line: string): boolean => line.endsWith('/tree/a.txt') || line.endsWith('/tree/hard.txt'),
    );
    expect(fileRows).toHaveLength(HARDLINK_PAIR_COUNT);
    expect(fileRows.filter((line: string): boolean => line.startsWith('0\t')))
      .toHaveLength(CollectionSizes.single);
  });
});

it('does not traverse a symlink root unless follow is enabled', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('real');
    await fixture.write('real/child.txt', 'child');
    await fixture.link('linkdir', 'real');
    const unlinked = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      all: true,
      paths: ['linkdir'],
    });
    const lines = writeFixtureSupport.text(unlinked).trim()
      .split('\n');
    expect(lines).toHaveLength(CollectionSizes.single);
    expect(lines.at(SequenceIndexes.first)?.endsWith('\tlinkdir')).toBe(true);
    const followed = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      all: true,
      follow: true,
      paths: ['linkdir'],
    });
    expect(writeFixtureSupport.text(followed)).toContain('child.txt');
  });
});

it('limits recursion depth and stays on one filesystem', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/sub');
    expect(await fixture.exists('tree/sub')).toBe(true);
    await fixture.write('tree/sub/file.txt', 'x');
    const limited = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      all: true,
      maxDepth: ROOT_MAX_DEPTH,
      paths: ['tree'],
    });
    const lines = writeFixtureSupport.text(limited).trim()
      .split('\n');
    expect(lines).toHaveLength(DEPTH_LIMITED_ROW_COUNT);
    expect(lines.some((line: string): boolean => line.endsWith('/tree/sub'))).toBe(true);
    const single = await writeFixtureSupport.invoke(new DuTool(), fixture, {
      oneFileSystem: true,
      paths: ['tree'],
    });
    expect(typeof single.metadata.total).toBe('number');
  });
});

it('asserts permission and maps missing paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'x');
    await writeFixtureSupport.invoke(
      new DuTool(),
      fixture,
      { paths: ['a.txt'] },
    );
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    await writeFixtureSupport.bind(fixture, new DuTool()).rejects({ paths: ['missing'] }, 'not-found');
  });
});

it('maps traversal read failures to access errors', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await writeFixtureSupport.bind(fixture, new DuTool()).rejects({ paths: ['tree'] }, 'access');
  }, {
    runtimeOverrides: {
      readdir: errorSupport.failingFs('EACCES', 'readdir denied'),
    },
  });
});
