import { expect, it } from 'vitest';
import { ComputeTextDiff } from '@/tools/text/compare/diff/compute-text-diff.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { FormatDiff } from '@/tools/text/compare/diff/format-diff.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';

const BINARY_NUL_BYTE = 0;
const UNIFIED_CONTEXT_LINES = 3;

it('classifies boundaries and builds diff results', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const formatter = new FormatDiff();
    const dirStats = await fixture.runtime.fs.stat(fixture.root);
    const fileStats = await fixture.runtime.fs.stat(`${fixture.root}/file.txt`);
    expect(formatter.boundaryKind(dirStats)).toBe('directory');
    expect(formatter.boundaryKind(fileStats)).toBe('file');
    expect(formatter.boundaryKind(NO_VALUE)).toBe('file');
    const equal = formatter.result(true);
    expect(textToolSupport.text(equal)).toBe('');
    expect(equal.exitCode).toBe(ExitCodes.success);
    expect(equal.metadata).toEqual({ differences: false });
    const different = formatter.result(false, 'changed\n');
    expect(textToolSupport.text(different)).toBe('changed\n');
    expect(different.exitCode).toBe(ExitCodes.failure);
    expect(different.metadata).toEqual({ differences: true });
  });
});

it('detects binary data and normalizes text', (): void => {
  const differ = new ComputeTextDiff();
  expect(differ.looksBinary(Buffer.from([BINARY_NUL_BYTE]), Buffer.from('a'))).toBe(true);
  expect(differ.looksBinary(Buffer.from('a'), Buffer.from([BINARY_NUL_BYTE]))).toBe(true);
  expect(differ.looksBinary(Buffer.from('a'), Buffer.from('b'))).toBe(false);
  expect(differ.normalize('A B', { left: '', right: '' })).toBe('A B');
  expect(differ.normalize('A B', {
    ignoreCase: true,
    left: '',
    right: '',
  })).toBe('a b');
  expect(differ.normalize('A B', {
    ignoreWhitespace: true,
    left: '',
    right: '',
  })).toBe('AB');
  expect(differ.normalize('A B\nC\n', {
    ignoreWhitespace: true,
    left: '',
    right: '',
  })).toBe('AB\nC\n');
  expect(differ.normalize('A B', {
    ignoreCase: true,
    ignoreWhitespace: true,
    left: '',
    right: '',
  })).toBe('ab');
});

it('builds unified patches', (): void => {
  const patch = new ComputeTextDiff().patch({
    left: 'left',
    newText: 'new\n',
    oldText: 'old\n',
    right: 'right',
    unified: UNIFIED_CONTEXT_LINES,
  });
  expect(patch).toContain('--- left');
  expect(patch).toContain('+++ right');
  expect(patch).toContain('+new');
  const compared = new ComputeTextDiff().patch({
    input: {
      ignoreCase: true,
      left: '',
      right: '',
    },
    left: 'left',
    newText: 'Y',
    oldText: 'X',
    right: 'right',
    unified: UNIFIED_CONTEXT_LINES,
  });
  expect(compared).toContain('-X');
  expect(compared).toContain('+Y');
});
