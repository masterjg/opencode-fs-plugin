import { expect, it } from 'vitest';
import { DiffTool } from '@/tools/text/compare/diff-tool.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';

const REQUESTED_PATH_COUNT = 2;
const UNIFIED_CONTEXT_LINES = 1;

it('compares equal and normalized files and reports permissions', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx, permission): Promise<void> => {
    await fixture.write('a.txt', 'A B\n');
    await fixture.write('b.txt', 'a b\n');
    await fixture.write('same.txt', 'same');
    const tool = new DiffTool();
    const equal = await textToolSupport.run(
      tool,
      ctx,
      { left: 'same.txt', right: 'same.txt' },
    );
    expect(equal.exitCode).toBe(ExitCodes.success);
    expect(textToolSupport.text(equal)).toBe('');
    const normalized = await textToolSupport.run(tool, ctx, {
      ignoreCase: true,
      ignoreWhitespace: true,
      left: 'a.txt',
      right: 'b.txt',
    });
    expect(normalized.exitCode).toBe(ExitCodes.success);
    expect(normalized.metadata).toEqual({ differences: false });
    expect(permission.requests.at(SequenceIndexes.first)).toHaveLength(REQUESTED_PATH_COUNT);
  });
});

it('reports differing files and unified patches', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const tool = new DiffTool();
    const patch = await textToolSupport.run(tool, ctx, {
      left: 'a.txt',
      right: 'b.txt',
      unified: UNIFIED_CONTEXT_LINES,
    });
    expect(patch.exitCode).toBe(ExitCodes.failure);
    expect(textToolSupport.text(patch)).toContain('--- a.txt');
    expect(textToolSupport.text(patch)).toContain('+b');
    const defaultPatch = await textToolSupport.run(
      tool,
      ctx,
      { left: 'a.txt', right: 'b.txt' },
    );
    expect(defaultPatch.exitCode).toBe(ExitCodes.failure);
  });
});

it('preserves original lines and newlines when ignoring case or whitespace', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.txt', 'a b\nCase\n');
    await fixture.write('b.txt', 'a  b\ncase\n');
    const tool = new DiffTool();
    const whitespace = textToolSupport.text(await textToolSupport.run(tool, ctx, {
      ignoreWhitespace: true,
      left: 'a.txt',
      right: 'b.txt',
    }));
    expect(whitespace).toContain('-Case');
    expect(whitespace).toContain('+case');
    expect(whitespace).not.toContain('No newline at end of file');
    expect(whitespace).not.toContain('abCase');
    const cased = textToolSupport.text(await textToolSupport.run(tool, ctx, {
      ignoreCase: true,
      left: 'a.txt',
      right: 'b.txt',
    }));
    expect(cased).toContain('-a b');
    expect(cased).toContain('+a  b');
    expect(cased).toContain(' case');
  });
});

it('marks only files without trailing newlines', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('no-newline-a', 'x');
    await fixture.write('no-newline-b', 'y');
    const noNewline = textToolSupport.text(await textToolSupport.run(new DiffTool(), ctx, {
      left: 'no-newline-a',
      right: 'no-newline-b',
    }));
    expect(noNewline).toContain('\\ No newline at end of file');
  });
});

it('reports binary files and brief differences', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('bin1.bin', '\0x');
    await fixture.write('bin2.bin', '\0y');
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const tool = new DiffTool();
    const binary = await textToolSupport.run(tool, ctx, {
      left: 'bin1.bin',
      right: 'bin2.bin',
    });
    expect(textToolSupport.text(binary)).toBe('Binary files bin1.bin and bin2.bin differ\n');
    const brief = await textToolSupport.run(tool, ctx, {
      brief: true,
      left: 'a.txt',
      right: 'b.txt',
    });
    expect(textToolSupport.text(brief)).toBe('Files a.txt and b.txt differ\n');
  });
});
