import {
  pathExists,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mktempTool } from '../../src/tools/mktemp.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/**
 * Runs mktemp with the mutation fixture.
 *
 * @param sb - Target sandbox.
 * @param input - Raw tool input.
 * @param options - Run options.
 * @returns The run result.
 */
export const runMktemp = async function runMktemp(
  sb: DeepReadonly<Sandbox>,
  input: unknown,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  return await runSpec(
    mktempTool,
    input,
    sb,
    options,
  );
};

/**
 * Returns the trimmed stdout of a mktemp run.
 *
 * @param result - Run result.
 * @returns The trimmed created path.
 */
export const output = function output(result: DeepReadonly<RunSpecResult<unknown>>): string {
  return result.result.stdout.toString().trim();
};

/**
 * Asserts a created path and that it exists.
 *
 * @param result - Run result.
 * @param expected - Expected created path.
 * @returns The created path.
 */
export const expectCreated = async function expectCreated(
  result: DeepReadonly<RunSpecResult<unknown>>,
  expected: string,
): Promise<string> {
  const created: string = output(result);
  expect(created).toBe(expected);
  expect(await pathExists(created)).toBe(true);
  return created;
};

/**
 * Verifies mktemp rejects an escaping or invalid input.
 *
 * @param sb - Target sandbox.
 * @param input - Raw tool input.
 * @returns Resolves when the input is rejected.
 */
export const expectInvalid = async function expectInvalid(sb: DeepReadonly<Sandbox>, input: unknown): Promise<void> {
  await expect(runMktemp(sb, input)).rejects.toMatchObject({ code: 'invalid' });
};
