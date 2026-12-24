import {
  type CheckFn,
  runnerFor,
  stdoutOf,
} from './edge-support.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const runDiff = runnerFor(diffTool);

/** Asserts the diff directory, ignore and binary branch behavior. */
export const diffCheck: CheckFn = async function diffCheck(result, { sb }): Promise<void> {
  const output: string = stdoutOf(result);
  expect(output).toContain('left/sub/a');
  expect(output).toContain('directory');
  await expect(runDiff(sb, { left: 'left', right: 'right' })).resolves.toBeTruthy();
  const input = { ...{ left: 'left', recursive: true }, ...{ right: 'right' } };
  expect(stdoutOf(await runDiff(sb, input))).toContain('directory');
  const whitespace = { ...{ ignoreWhitespace: true, left: 'left/sub/a' }, ...{ right: 'right/sub/a' } };
  expect((await runDiff(sb, whitespace)).result.exitCode).toBe(mv('magic1'));
  const folded = { ...{ ignoreCase: true, left: 'case1' }, ...{ right: 'case2' } };
  expect((await runDiff(sb, folded)).result.exitCode).toBe(mv('magic0'));
  expect(stdoutOf(await runDiff(sb, { left: 'bin1', right: 'bin2' }))).toContain('Binary files');
  const single = { ...{ left: 'left', recursive: true }, ...{ right: 'single' } };
  expect(stdoutOf(await runDiff(sb, single))).toContain('directory');
};
