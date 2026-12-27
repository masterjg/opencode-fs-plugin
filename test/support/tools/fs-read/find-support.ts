import * as path from 'node:path';
import { expect } from 'vitest';
import type { FindInput } from '@/tools/find/find-input.js';
import { FindTool } from '@/tools/find-tool.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type FindFixture = Parameters<Parameters<typeof writeFixtureSupport.withWriteFixture>[0]>[0];

type FindFixtureOptions = Parameters<typeof writeFixtureSupport.withWriteFixture>[1];

/** Invokes the find tool through the fixture run context. */
const invoke = async function invoke(fixture: FindFixture, input: Ro<FindInput>): Promise<ToolResult> {
  return await new FindTool().run(fixture.ctx, input, {});
};

/** Splits non-empty output lines. */
const lines = function lines(result: Ro<ToolResult>): string[] {
  const output: string = result.stdout.toString('utf8').trim();
  if (output === '') {
    return [];
  }
  return output.split('\n').filter((line: string): boolean => line.length > ZERO);
};

/** Asserts that a find invocation rejects with the expected error code. */
const rejectsCode = async function rejectsCode(
  fixture: FindFixture,
  input: Ro<FindInput>,
  code: string,
): Promise<void> => {
  await expect(invoke(fixture, input)).rejects.toMatchObject({ code });
};

/** Seeds the standard find tree with files, directories, hard link, and symlink. */
const seedTree = async function seedTree(fixture: FindFixture): Promise<void> {
  await fixture.mkdir('tree/sub/empty-dir');
  await fixture.write('tree/a.txt', 'alpha');
  await fixture.write('tree/b.log', 'beta!');
  await fixture.write('tree/empty.txt', '');
  await fixture.write('tree/sub/c.txt', 'c');
  await fixture.write('tree/.hidden.txt', 'h');
  await fixture.link('tree/link', 'a.txt');
  const source: string = path.join(fixture.root, 'tree', 'a.txt');
  await fixture.runtime.fs.link(source, path.join(fixture.root, 'tree', 'hard'));
};

/** Reads tool output as UTF-8 text. */
const text = function text(result: Ro<ToolResult>): string {
  return result.stdout.toString('utf8');
};

/** Runs a find fixture callback with standard write fixtures and options. */
const withFixture = async function withFixture(
  run: (fixture: FindFixture) => void | Promise<void>,
  options?: FindFixtureOptions,
): Promise<void> {
  if (typeof options === 'undefined') {
    await writeFixtureSupport.withWriteFixture(run);
    return;
  }
  await writeFixtureSupport.withWriteFixture(run, options);
};

/** Shared find tool fixture helpers. */
export const findSupport = {
  invoke,
  lines,
  rejectsCode,
  seedTree,
  text,
  withFixture,
};
