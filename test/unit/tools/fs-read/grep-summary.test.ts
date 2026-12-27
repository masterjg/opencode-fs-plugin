import { expect, it } from 'vitest';
import { grepSupport } from '@support/tools/fs-read/grep-support.js';
import { GrepTool } from '@/tools/grep-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';

it('counts matches with limits and filename prefixes', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\nhit\nhit\n');
    await fixture.write('second.txt', 'none\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      count: true,
      maxCount: TWO,
      paths: ['second.txt', 'main.txt'],
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('second.txt:0\nmain.txt:2\n');
    expect(result.metadata).toEqual({ files: TWO, matched: true });
  });
});

it('counts matches without limits or filename prefixes', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\nhit\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      count: true,
      path: 'main.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('2\n');
    expect(result.metadata).toEqual({ files: ONE, matched: true });
  });
});

it('lists files with matches once despite repeated hits', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\nhit\n');
    await fixture.write('second.txt', 'miss\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      filesWithMatches: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('main.txt\n');
    expect(result.metadata).toEqual({ files: TWO, matched: true });
  });
});

it('lists files without matches and suppresses matched names', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\n');
    await fixture.write('second.txt', 'miss\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      filesWithoutMatch: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('second.txt\n');
    expect(result.metadata).toEqual({ files: TWO, matched: true });
  });
});

it('finishes scans when maxCount is not reached', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('main.txt', 'hit\nhit\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      maxCount: THREE,
      path: 'main.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('hit\nhit\n');
    expect(result.metadata).toEqual({ files: ONE, matched: true });
  });
});

it('adds surrounding context around adjacent matches', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('ctx.txt', 'zero\nhit1\nhit2\nthree\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      context: ONE,
      lineNumbers: true,
      path: 'ctx.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('1-zero\n2:hit1\n3-hit2\n4-three\n');
    expect(result.metadata).toEqual({ files: ONE, matched: true });
  });
});

it('supports explicit after and before context windows', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('ctx.txt', 'zero\nhit\nthree\n');
    const tool = new GrepTool();
    const after = await grepSupport.invoke(tool, fixture, {
      after: ONE,
      path: 'ctx.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(after)).toBe('hit\nthree\n');
    const before = await grepSupport.invoke(tool, fixture, {
      before: ONE,
      path: 'ctx.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(before)).toBe('zero\nhit\n');
  });
});

it('returns unmatched metadata for a non-matching file', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await fixture.write('plain.txt', 'nothing\n');
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      path: 'plain.txt',
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('');
    expect(result.metadata).toEqual({ files: ONE, matched: false });
    expect(result.exitCode).toBe(ONE);
  });
});
