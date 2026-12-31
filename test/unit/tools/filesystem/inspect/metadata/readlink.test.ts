import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ReadlinkTool } from '@/tools/filesystem/inspect/readlink-tool.js';
import { readToolSupport } from '@support/tools/filesystem/read-tool-support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

it('exposes readlink tool metadata and schema', (): void => {
  const tool = new ReadlinkTool();
  expect(tool.name).toBe('readlink');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('Linux `readlink` semantics');
  expect(tool.schema).toMatchObject({ additionalProperties: false, type: 'object' });
});

it('prints raw symlink targets with newline control', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 'target');
    await fixture.link('first', 'target.txt');
    await fixture.link('second', 'target.txt');
    const lines = await new ReadlinkTool().run(fixture.ctx, {
      paths: ['first', 'second'],
    }, {});
    expect(lines.stdout.toString('utf8')).toBe('target.txt\ntarget.txt\n');
    expect(lines.metadata).toEqual({ mode: 'raw', paths: ['first', 'second'] });
    const joined = await new ReadlinkTool().run(fixture.ctx, {
      noNewline: true,
      paths: ['first', 'second'],
    }, {});
    expect(joined.stdout.toString('utf8')).toBe('target.txttarget.txt');
    const explicit = await new ReadlinkTool().run(fixture.ctx, {
      mode: 'raw',
      paths: ['first'],
    }, {});
    expect(explicit.stdout.toString('utf8')).toBe('target.txt\n');
  });
});

it('rejects raw mode on non-symlinks', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await expect(new ReadlinkTool().run(fixture.ctx, {
      mode: 'raw',
      paths: ['file.txt'],
    }, {})).rejects.toMatchObject({
      code: 'not-file',
      message: '"file.txt" is not a symbolic link.',
    });
  });
});

it('resolves existing targets and dangling errors', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await fixture.link('link', 'target.txt');
    await fixture.link('dangling', 'missing.txt');
    const existing = await new ReadlinkTool().run(fixture.ctx, {
      mode: 'existing',
      paths: ['link'],
    }, {});
    expect(existing.stdout.toString('utf8')).toBe(`${path.join(fixture.root, 'target.txt')}\n`);
    await expect(new ReadlinkTool().run(fixture.ctx, {
      mode: 'existing',
      paths: ['dangling'],
    }, {})).rejects.toMatchObject({
      code: 'not-found',
      message: 'Not found: "dangling"',
    });
  });
});

it('resolves canonical paths and dangling link chains', async (): Promise<void> => {
  await readToolSupport.withReadToolFixture(async (fixture): Promise<void> => {
    await fixture.write('target.txt', 't');
    await fixture.link('target-link', 'target.txt');
    await fixture.link('first', 'second');
    await fixture.link('second', 'missing.txt');
    const regular = await new ReadlinkTool().run(fixture.ctx, {
      mode: 'canonical',
      paths: ['target.txt'],
    }, {});
    expect(regular.stdout.toString('utf8')).toBe(`${path.join(fixture.root, 'target.txt')}\n`);
    const dangling = await new ReadlinkTool().run(fixture.ctx, {
      mode: 'canonical',
      paths: ['first'],
    }, {});
    expect(dangling.stdout.toString('utf8')).toBe(`${path.join(fixture.root, 'missing.txt')}\n`);
    const missing = await new ReadlinkTool().run(fixture.ctx, {
      mode: 'missing',
      paths: ['target-link', 'first'],
    }, {});
    expect(missing.stdout.toString('utf8')).toBe(
      `${path.join(fixture.root, 'target.txt')}\n${path.join(fixture.root, 'missing.txt')}\n`,
    );
  });
});

it('resolves missing paths and asserts permissions', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new ReadlinkTool(), fixture, {
      mode: 'missing',
      paths: ['new/link'],
    });
    const expected = path.join(
      fixture.root,
      'new',
      'link',
    );
    expect(writeFixtureSupport.text(result)).toBe(`${expected}\n`);
    expect(result.metadata).toEqual({ mode: 'missing', paths: ['new/link'] });
    const { requests } = fixture.permission;
    expect(requests).toHaveLength(CollectionSizes.single);
    expect(requests.at(SequenceIndexes.first)?.at(SequenceIndexes.first)?.boundary)
      .toBe(expected);
  });
});

