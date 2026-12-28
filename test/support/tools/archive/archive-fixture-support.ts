import * as path from 'node:path';
import type { ArchiveFixture } from './archive-fixture.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { toolInvoker } from '@support/tool/tool-invoker.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import type { ZERO } from '@/core/support/numbers/zero.js';

type WriteArguments = Parameters<typeof writeFixtureSupport.withWriteFixture>;

type WriteFixture = Parameters<WriteArguments[typeof ZERO]>[typeof ZERO];

const makeFixture = (base: WriteFixture): ArchiveFixture => ({
  chmod: base.chmod,
  ctx: base.ctx,
  exists: base.exists,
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

const withArchiveFixture = async (
  run: (fixture: Ro<ArchiveFixture>) => Promise<void> | void,
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (base): Promise<void> => {
    await run(makeFixture(base));
  });
};

/** Shared sandbox fixture and invocation helpers for archive tool tests. */
export const archiveFixtureSupport = { withArchiveFixture };
