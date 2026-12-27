import * as path from 'node:path';
import type { IO } from '@/core/contracts/io.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { Stats } from 'node:fs';
import type { TestRuntime } from '@support/test-runtime.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

interface BaseFixture {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Sandbox;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Shared sandbox fixture and invocation helpers for archive tool tests. */
export interface ArchiveFixture {
  readonly chmod: (relative: string, mode: number) => Promise<void>;
  readonly ctx: Ro<RunContext>;
  readonly exists: (relative: string) => Promise<boolean>;
  readonly invoke: <I>(
    tool: Ro<ToolSpec<I>>,
    input: NoInfer<Ro<I>>,
    io?: Ro<IO>,
  ) => Promise<ToolResult>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly lstat: (relative: string) => Promise<Stats>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly permission: Ro<RecordingPermissionGate>;
  readonly read: (relative: string) => Promise<string>;
  readonly readBytes: (relative: string) => Promise<Buffer>;
  readonly readlink: (relative: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly text: (result: Ro<ToolResult>) => string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

const makeFileTools = (
  base: Ro<BaseFixture>,
  full: (relative: string) => string,
): Pick<ArchiveFixture, 'chmod' | 'exists' | 'lstat' | 'mkdir' | 'read' | 'readBytes' | 'readlink'> => ({
  chmod: async (relative: string, mode: number): Promise<void> => {
    await base.runtime.fs.chmod(full(relative), mode);
  },
  exists: async (relative: string): Promise<boolean> => {
    try {
      await base.runtime.fs.lstat(full(relative));
      return true;
    } catch {
      return false;
    }
  },
  lstat: async (relative: string): Promise<Stats> => await base.runtime.fs.lstat(full(relative)),
  mkdir: async (relative: string): Promise<string> => {
    const target: string = full(relative);
    await base.runtime.fs.mkdir(target, { recursive: true });
    return target;
  },
  read: async (relative: string): Promise<string> => await base.runtime.fs.readFile(full(relative), 'utf8'),
  readBytes: async (relative: string): Promise<Buffer> => await base.runtime.fs.readFile(full(relative)),
  readlink: async (relative: string): Promise<string> => await base.runtime.fs.readlink(full(relative)),
});

const makeContextTools = (
  base: Ro<BaseFixture>,
  ctx: Ro<RunContext>,
  permission: Ro<RecordingPermissionGate>,
): Pick<
  ArchiveFixture,
  'ctx' | 'invoke' | 'link' | 'permission' | 'root' | 'runtime' | 'sandbox' | 'text' | 'write'
> => ({
  ctx,
  invoke: async <I>(
    tool: Ro<ToolSpec<I>>,
    input: NoInfer<Ro<I>>,
    io: Ro<IO> = {},
  ): Promise<ToolResult> => await tool.run(
    ctx,
    input,
    io,
  ),
  link: base.link,
  permission,
  root: base.root,
  runtime: base.runtime,
  sandbox: base.sandbox,
  text: (result: Ro<ToolResult>): string => result.stdout.toString('utf8'),
  write: base.write,
});

const makeFixture = (base: Ro<BaseFixture>): ArchiveFixture => {
  const full = (relative: string): string => path.join(base.root, relative);
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  const ctx: Ro<RunContext> = runContextSupport.create({
    permission,
    runtime: base.runtime,
    sandbox: base.sandbox,
  });
  return {
    ...makeFileTools(base, full),
    ...makeContextTools(
      base,
      ctx,
      permission,
    ),
  };
};

const withArchiveFixture = async (
  run: (fixture: Ro<ArchiveFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    await run(makeFixture(base));
  });
};

/** Shared sandbox fixture and invocation helpers for archive tool tests. */
export const archiveFixtureSupport = { withArchiveFixture };
