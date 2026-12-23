import { magic0, magic1 } from '../magic-numbers.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import {
  stdoutOf,
} from './edge-support.js';

const basicDiffChecks = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await expect(runSpec(
    diffTool,
    { left: 'left', right: 'right' },
    sb,
  )).resolves.toBeTruthy();
  expect(stdoutOf(await runSpec(
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    sb,
  ))).toContain('directory');
};

const ignoreDiffChecks = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  expect(
    (
      await runSpec(
        diffTool,
        {
          ignoreWhitespace: true,
          left: 'left/sub/a',
          right: 'right/sub/a',
        },
        sb,
      )
    ).result.exitCode,
  ).toBe(magic1);
  expect(
    (
      await runSpec(
        diffTool,
        {
          ignoreCase: true,
          left: 'case1',
          right: 'case2',
        },
        sb,
      )
    ).result.exitCode,
  ).toBe(magic0);
};

const binaryDiffChecks = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  expect(stdoutOf(await runSpec(
    diffTool,
    { left: 'bin1', right: 'bin2' },
    sb,
  ))).toContain('Binary files');
  expect(
    stdoutOf(
      await runSpec(
        diffTool,
        {
          left: 'left',
          recursive: true,
          right: 'single',
        },
        sb,
      ),
    ),
  ).toContain('directory');
};

/** Asserts the diff directory, ignore and binary branch behavior. */
export const diffCheck = async (
  result: DeepReadonly<RunSpecResult<never>>,
  context: DeepReadonly<CaseContext>,
): Promise<void> => {
  expect(stdoutOf(result)).toContain('left/sub/a');
  expect(stdoutOf(result)).toContain('directory');
  await basicDiffChecks(context);
  await ignoreDiffChecks(context);
  await binaryDiffChecks(context);
};
