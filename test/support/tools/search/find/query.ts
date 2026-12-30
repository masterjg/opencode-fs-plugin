import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { expect } from 'vitest';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { FindTool } from '@/tools/search/find-tool.js';
import type { Ro } from '@/core/readonly/ro.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';

/**
 * Sets both access and modification times on one fixture file.
 *
 * @param fixture The fixture input.
 * @param options The options input.
 */
const setTime = async (
  fixture: Readonly<{
    readonly utimes: (
      relative: string,
      atime: Ro<Date>,
      mtime: Ro<Date>,
    ) => Promise<void>;
  }>,
  options: Readonly<{ readonly date: Ro<Date>; readonly relative: string }>,
): Promise<void> => await fixture.utimes(
  options.relative,
  options.date,
  options.date,
);

/**
 * Invokes the find tool through the fixture run context.
 *
 * @param fixture The fixture input.
 * @param input The input argument.
 * @returns The resulting value.
 */
const invoke = async function invoke(fixture: Ro<WriteFixture>, input: Ro<FindInput>): Promise<ToolResult> {
  return await toolInvoker.invoke(
    new FindTool(),
    fixture,
    input,
  );
};

/**
 * Splits non-empty output lines.
 *
 * @param result The result input.
 * @returns The resulting value.
 */
const lines = function lines(result: Ro<ToolResult>): string[] {
  const output: string = result.stdout.toString('utf8').trim();
  if (output === '') {
    return [];
  }
  return output.split('\n').filter((line: string): boolean => line.length > CollectionSizes.empty);
};

/**
 * Joins a fixture root and relative path.
 *
 * @param fixture The fixture input.
 * @param relative The relative input.
 * @returns The resulting value.
 */
const pathOf = (
  fixture: Readonly<{ readonly root: string }>,
  relative: string,
): string => path.join(fixture.root, relative);

/**
 * Asserts that a find invocation rejects with the expected error code.
 *
 * @param fixture The fixture input.
 * @param input The input argument.
 * @param code The code input.
 */
const rejectsCode = async function rejectsCode(
  fixture: Ro<WriteFixture>,
  input: Ro<FindInput>,
  code: string,
): Promise<void> {
  await expect(invoke(fixture, input)).rejects.toMatchObject({ code });
};

/**
 * Asserts that a find invocation rejects as invalid input.
 *
 * @param fixture The fixture input.
 * @param input The input argument.
 */
const rejectsInvalid = async function rejectsInvalid(
  fixture: Ro<WriteFixture>,
  input: Ro<FindInput>,
): Promise<void> {
  await rejectsCode(
    fixture,
    input,
    'invalid',
  );
};

/**
 * Shared find tool invocation and output helpers.
 */
export const query = {
  invoke,
  lines,
  path: pathOf,
  rejectsCode,
  rejectsInvalid,
  setTime,
};
