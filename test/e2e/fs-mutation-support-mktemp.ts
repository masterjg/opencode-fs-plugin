import { pathExists, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mktempTool } from '../../src/tools/mktemp.js';
import { runnerFor } from './edge-support.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Runs mktemp with the mutation fixture. */
export const runMktemp = runnerFor(mktempTool);

/** Returns the trimmed stdout of a mktemp run. */
export const output = (result: DeepReadonly<RunSpecResult<unknown>>): string => result.result.stdout.toString().trim();

/** Asserts a created path and that it exists. */
export const expectCreated: (
  result: DeepReadonly<RunSpecResult<unknown>>,
  expected: string,
) => Promise<string> = async (
  result,
  expected,
): Promise<string> => {
  const created: string = output(result);
  expect(created).toBe(expected);
  const present: boolean = await pathExists(created);
  if (!present) {
    throw new Error(`mktemp output does not exist: ${created}`);
  }
  return created;
};

/** Verifies mktemp rejects an escaping or invalid input. */
export const expectInvalid = async (
  [sb, input]: readonly [DeepReadonly<Sandbox>, unknown],
): Promise<void> => {
  const rejected: Promise<RunSpecResult<unknown>> = runMktemp(sb, input);
  await expect(rejected).rejects.toMatchObject({ code: 'invalid' });
};
