import * as path from 'node:path';
import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

type FixtureParameterPosition = 0;

type RunParameterPosition = 0;

type WriteArguments = Parameters<typeof writeFixtureSupport.withWriteFixture>;

type WriteFixture = Parameters<
  WriteArguments[RunParameterPosition]
>[FixtureParameterPosition];

/**
 * Creates the fixture.
 *
 * @param base The base input.
 * @returns The resulting value.
 */
const makeFixture = (base: WriteFixture): ArchiveFixture => ({
  chmod: base.chmod,
  ctx: base.ctx,
  exists: base.exists,

  /**
   * Handles the invoke operation.
   *
   * @param tool The tool input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  invoke: async <I>(
    tool: Ro<ToolSpec<I>>,
    input: NoInfer<Ro<I>>,
    io: Ro<IO> = {},
  ): Promise<ToolResult> => await toolInvoker.invoke(
    tool,
    base,
    input,
    io,
  ),
  link: base.link,
  lstat: base.lstat,
  mkdir: base.mkdir,
  permission: base.permission,
  read: base.read,

  /**
   * Reads the bytes.
   *
   * @param relative The relative input.
   * @returns The resulting value.
   */
  readBytes: async (relative: string): Promise<Buffer> => await base.runtime.fs.readFile(
    path.join(base.root, relative),
  ),
  readlink: base.readlink,
  root: base.root,
  runtime: base.runtime,
  sandbox: base.sandbox,
  text: toolInvoker.text,
  write: base.write,
});

/**
 * Handles the with archive fixture operation.
 *
 * @param run The run input.
 */
const withArchiveFixture = async (
  run: (fixture: Ro<ArchiveFixture>) => Promise<void> | void,
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (base): Promise<void> => {
    await run(makeFixture(base));
  });
};

/**
 * Shared sandbox fixture and invocation helpers for archive tool tests.
 */
export const fixtureSupport = { withArchiveFixture };
