import * as path from 'node:path';
import { expect, it } from 'vitest';
import { mktempSupport } from '@support/tools/filesystem/mktemp-support.js';
import { MktempTool } from '@/tools/filesystem/create/mktemp-tool.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const PRIVATE_FILE_MODE = 0o600;
const PRIVATE_DIRECTORY_MODE = 0o700;
const PERMISSION_BITS_MODULUS = 4096;

it('exposes mktemp tool metadata and schema', (): void => {
  const tool = new MktempTool();
  expect(tool.name).toBe('mktemp');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('Linux `mktemp` semantics');
  expect(tool.schema).toMatchObject({ additionalProperties: false, type: 'object' });
});

it('creates a unique file in tmpdir with a trusted permission', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    const result = await mktempSupport.invoke(fixture, {});
    const candidate: string = mktempSupport.text(result).trimEnd();
    expect(mktempSupport.text(result)).toBe(`${candidate}\n`);
    expect(result.metadata).toEqual({ directory: false, path: candidate });
    expect(path.dirname(candidate)).toBe(fixture.tmpdir);
    expect(path.basename(candidate)).toMatch(/^tmp\.[0-9a-f]{10}$/u);
    expect((await fixture.runtime.fs.stat(candidate)).mode % PERMISSION_BITS_MODULUS)
      .toBe(PRIVATE_FILE_MODE);
    expect(fixture.permission.trusted).toEqual([[path.join(fixture.tmpdir, '*')]]);
  });
});

it('creates a directory with a template prefix and suffix', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    const result = await mktempSupport.invoke(fixture, {
      directory: true,
      suffix: '.d',
      template: 'work.XXXX',
    });
    const candidate: string = mktempSupport.text(result).trimEnd();
    expect(result.metadata).toEqual({ directory: true, path: candidate });
    expect(path.basename(candidate)).toMatch(/^work\.[0-9a-f]{4}\.d$/u);
    const stats = await fixture.runtime.fs.lstat(candidate);
    expect(stats.isDirectory()).toBe(true);
    expect(stats.mode % PERMISSION_BITS_MODULUS).toBe(PRIVATE_DIRECTORY_MODE);
  });
});

it('uses an existing tmpdir and asserts its wildcard resource', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await fixture.runtime.fs.mkdir(path.join(fixture.root, 'sub'), { recursive: true });
    const result = await mktempSupport.invoke(fixture, { tmpdir: 'sub' });
    const candidate: string = mktempSupport.text(result).trimEnd();
    const dir: string = path.join(fixture.root, 'sub');
    expect(path.dirname(candidate)).toBe(dir);
    expect(fixture.permission.trusted).toEqual([]);
    const entry = fixture.permission.requests
      .at(SequenceIndexes.first)?.at(SequenceIndexes.first);
    expect(entry?.boundary).toBe(dir);
    expect(entry?.resource).toBe('sub/*');
  });
});

it('fails when an explicit tmpdir does not exist', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await expect(mktempSupport.invoke(fixture, { tmpdir: 'missing' }))
      .rejects.toMatchObject({ code: 'not-found' });
    await expect(fixture.runtime.fs.access(path.join(fixture.root, 'missing')))
      .rejects.toThrow();
    expect(fixture.permission.trusted).toEqual([]);
  });
});

it('maps a root tmpdir to the root wildcard resource', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await mktempSupport.invoke(fixture, { tmpdir: '.' });
    const entry = fixture.permission.requests
      .at(SequenceIndexes.first)?.at(SequenceIndexes.first);
    expect(entry?.resource).toBe('./*');
  });
});
