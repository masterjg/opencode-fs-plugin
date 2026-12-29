import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { grepSupport } from '@support/tools/search/grep-support.js';
import { GrepTool } from '@/tools/search/grep-tool.js';

const MATCHED_FILE_PAIR_COUNT = 2;

it('exposes grep metadata and finds a literal file match', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'one\nError two\nthree\n');
    const tool = new GrepTool();
    expect(tool.name).toBe('grep');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe('filter');
    const result = await grepSupport.invoke(tool, fixture, {
      path: 'main.txt',
      pattern: 'Error',
    });
    expect(result.metadata).toEqual({ files: CollectionSizes.single, matched: true });
    expect(grepSupport.text(result)).toBe('Error two\n');
    expect(result.exitCode).toBe(ExitCodes.success);
  });
});

it('matches case-insensitively with line numbers across files', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'one\nError two\nthree\n');
    await fixture.write('second.txt', 'error\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      ignoreCase: true,
      lineNumbers: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'error',
    });
    expect(result.metadata).toEqual({ files: MATCHED_FILE_PAIR_COUNT, matched: true });
    expect(grepSupport.text(result)).toBe('main.txt:2:Error two\nsecond.txt:1:error\n');
  });
});

it('suppresses filenames with noFilename across multiple files', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'one\nError two\n');
    await fixture.write('second.txt', 'nothing\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      noFilename: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'Error',
    });
    expect(grepSupport.text(result)).toBe('Error two\n');
    expect(result.metadata).toEqual({ files: MATCHED_FILE_PAIR_COUNT, matched: true });
  });
});

it('forces and suppresses filenames for single file probes', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'one\nError two\n');
    const tool = new GrepTool();
    const forced = await grepSupport.invoke(tool, fixture, {
      path: 'main.txt',
      pattern: 'Error',
      withFilename: true,
    });
    expect(grepSupport.text(forced)).toBe('main.txt:Error two\n');
    const recursive = await grepSupport.invoke(tool, fixture, {
      path: 'main.txt',
      pattern: 'Error',
      recursive: true,
    });
    expect(grepSupport.text(recursive)).toBe('main.txt:Error two\n');
  });
});

it('greps standard input chunks and reports no matches', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    const tool = new GrepTool();
    const matched = await grepSupport.invoke(tool, fixture, { pattern: 'x' }, {
      stdin: chunkStream([Buffer.from('x\n'), Buffer.from('y\n')]),
    });
    expect(grepSupport.text(matched)).toBe('x\n');
    expect(matched.metadata).toEqual({ files: CollectionSizes.empty, matched: true });
    const missed = await grepSupport.invoke(tool, fixture, { pattern: 'z' }, {
      stdin: chunkStream([Buffer.from('x\ny\n')]),
    });
    expect(grepSupport.text(missed)).toBe('');
    expect(missed.metadata).toEqual({ files: CollectionSizes.empty, matched: false });
    expect(missed.exitCode).toBe(ExitCodes.failure);
  });
});

it('rejects missing stdin and invalid patterns', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\n');
    const tool = new GrepTool();
    await expect(grepSupport.invoke(
      tool,
      fixture,
      { pattern: 'x' },
    )).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(grepSupport.invoke(tool, fixture, {
      paths: [],
      pattern: 'x',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(grepSupport.invoke(tool, fixture, {
      path: 'main.txt',
      pattern: '[',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('matches word line and invert flags', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('words.txt', 'one\ntwo one\nfour\n');
    const tool = new GrepTool();
    const word = await grepSupport.invoke(tool, fixture, {
      path: 'words.txt',
      pattern: 'one',
      word: true,
    });
    expect(grepSupport.text(word)).toBe('one\ntwo one\n');
    const line = await grepSupport.invoke(tool, fixture, {
      line: true,
      path: 'words.txt',
      pattern: 'one',
    });
    expect(grepSupport.text(line)).toBe('one\n');
    const inverted = await grepSupport.invoke(tool, fixture, {
      invert: true,
      path: 'words.txt',
      pattern: 'one',
    });
    expect(grepSupport.text(inverted)).toBe('four\n');
  });
});

it('prints every only-matching occurrence with prefixes', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a1a\na2a\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      lineNumbers: true,
      onlyMatching: true,
      path: 'a.txt',
      pattern: 'a',
      withFilename: true,
    });
    expect(grepSupport.text(result)).toBe('a.txt:1:a\na.txt:1:a\na.txt:2:a\na.txt:2:a\n');
  });
});

it('escapes fixed string patterns', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a.b\naxb\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      fixed: true,
      path: 'a.txt',
      pattern: 'a.b',
    });
    expect(grepSupport.text(result)).toBe('a.b\n');
  });
});
