import * as path from 'node:path';
import { readToolSupport } from '@support/tools/fs-read/read-tool-support.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { Stats } from 'node:fs';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

/** Base fixture fields provided by the shared read-tool fixture. */
interface BaseFixture {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Complete fs-read fixture with mutation, query, and invocation helpers. */
interface ReadFixture {
  readonly chmod: (relative: string, mode: number) => Promise<void>;
  readonly ctx: Ro<RunContext>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly lstat: (relative: string) => Promise<Stats>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly permission: RecordingPermissionGate;
  readonly readFile: (relative: string) => Promise<string>;
  readonly readlink: (relative: string) => Promise<string>;
  readonly root: string;
  readonly run: <I>(tool: Ro<ToolSpec<I>>, input: Ro<I>) => Promise<ToolResult>;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
  readonly utimes: (relative: string, date: Ro<Date>) => Promise<void>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Joins a fixture root and relative path. */
const fixturePath = function fixturePath(root: string, relative: string): string {
  return path.join(root, relative);
};

/** Builds fixture path mutation helpers. */
const makeInputOperations = function makeInputOperations(
  base: Ro<BaseFixture>,
): Pick<ReadFixture, 'chmod' | 'mkdir' | 'utimes'> {
  return {
    chmod: async (relative: string, mode: number): Promise<void> => {
      await base.runtime.fs.chmod(fixturePath(base.root, relative), mode);
    },
    mkdir: async (relative: string): Promise<string> => {
      const target: string = fixturePath(base.root, relative);
      await base.runtime.fs.mkdir(target, { recursive: true });
      return target;
    },
    utimes: async (relative: string, date: Ro<Date>): Promise<void> => {
      const target: string = fixturePath(base.root, relative);
      await base.runtime.fs.utimes(target, date, date);
    },
  };
};

/** Builds fixture metadata and content query helpers. */
const makeQueryOperations = function makeQueryOperations(
  base: Ro<BaseFixture>,
): Pick<ReadFixture, 'lstat' | 'readFile' | 'readlink'> {
  return {
    lstat: async (relative: string): Promise<Stats> => await base.runtime.fs.lstat(
      fixturePath(base.root, relative),
    ),
    readFile: async (relative: string): Promise<string> => await base.runtime.fs.readFile(
      fixturePath(base.root, relative),
      'utf8',
    ),
    readlink: async (relative: string): Promise<string> => await base.runtime.fs.readlink(
      fixturePath(base.root, relative),
    ),
  };
};

/** Builds the tool invocation helper bound to one run context. */
const makeRun = function makeRun(ctx: Ro<RunContext>): ReadFixture['run'] {
  return async <I>(tool: Ro<ToolSpec<I>>, input: Ro<I>): Promise<ToolResult> => await tool.run(
    ctx,
    input,
    {},
  );
};

/** Builds a complete read fixture with a fresh recording permission gate. */
const makeFixture = function makeFixture(base: Ro<BaseFixture>): ReadFixture {
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  const ctx: RunContext = runContextSupport.create({
    permission,
    runtime: base.runtime,
    sandbox: base.sandbox,
  });
  return {
    ...base,
    ...makeInputOperations(base),
    ...makeQueryOperations(base),
    ctx,
    permission,
    run: makeRun(ctx),
  };
};

/** Runs a test callback against the generic fs-read fixture. */
const withFixture = async function withFixture(
  run: (fixture: Ro<ReadFixture>) => void | Promise<void>,
): Promise<void> {
  await readToolSupport.withReadToolFixture(async (base): Promise<void> => {
    await run(makeFixture(base));
  });
};

/** Shared fs-read fixtures and invocation helpers for ls and stat tests. */
export const lsSupport = {
  text: (result: Ro<ToolResult>): string => result.stdout.toString('utf8'),
  withFixture,
};
