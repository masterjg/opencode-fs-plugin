import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { CanonicalSandboxFactory } from '@/core/sandbox/canonical-sandbox-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { Stats } from 'node:fs';
import { TestRuntime } from '@support/test-runtime.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

const PERMISSION_MASK = 4096;

interface WriteFixtureOptions {
  readonly concurrency?: number;
  readonly env?: (root: string) => Readonly<Record<string, string | undefined>>;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
  readonly sandboxOverrides?: Readonly<Record<string, unknown>>;
}

interface BaseFixture {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface FixtureContext {
  readonly ctx: Ro<RunContext>;
  readonly permission: RecordingPermissionGate;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
}

interface WriteFixture extends FixtureContext {
  readonly chmod: (relative: string, mode: number) => Promise<void>;
  readonly exists: (relative: string) => Promise<boolean>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly lstat: (relative: string) => Promise<Stats>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly read: (relative: string) => Promise<string>;
  readonly readlink: (relative: string) => Promise<string>;
  readonly root: string;
  readonly stat: (relative: string) => Promise<Stats>;
  readonly utimes: (
    relative: string,
    atime: Ro<Date>,
    mtime: Ro<Date>,
  ) => Promise<void>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

const makeSandbox = async (runtime: Ro<TestRuntime>, root: string): Promise<Sandbox> => {
  const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
  return await factory.create(root);
};

const makeContext = (base: Ro<BaseFixture>, options: Ro<WriteFixtureOptions>): FixtureContext => {
  const runtime: Ro<Runtime> = typeof options.runtimeOverrides === 'undefined'
    ? base.runtime
    : runtimeOverrideSupport.overrideRuntime(base.runtime, options.runtimeOverrides);
  const sandbox: Ro<Sandbox> = typeof options.sandboxOverrides === 'undefined'
    ? base.sandbox
    : sandboxOverrideSupport.override(base.sandbox, options.sandboxOverrides);
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  const ctx: RunContext = runContextSupport.create({
    ...typeof options.concurrency === 'undefined' ? {} : { concurrency: options.concurrency },
    permission,
    runtime,
    sandbox,
  });
  return {
    ctx,
    permission,
    runtime,
    sandbox,
  };
};

const makeInputOperations = (base: Ro<BaseFixture>): Pick<
  WriteFixture,
  'chmod' | 'link' | 'mkdir' | 'utimes' | 'write'
> => {
  const full = (relative: string): string => path.join(base.root, relative);
  return {
    chmod: async (relative: string, mode: number): Promise<void> => {
      await base.runtime.fs.chmod(full(relative), mode);
    },
    link: base.link,
    mkdir: async (relative: string): Promise<string> => {
      const target: string = full(relative);
      await base.runtime.fs.mkdir(target, { recursive: true });
      return target;
    },
    utimes: async (relative: string, atime: Ro<Date>, mtime: Ro<Date>): Promise<void> => {
      await base.runtime.fs.utimes(
        full(relative),
        atime,
        mtime,
      );
    },
    write: base.write,
  };
};

const makeQueryOperations = (base: Ro<BaseFixture>): Pick<
  WriteFixture,
  'exists' | 'lstat' | 'read' | 'readlink' | 'stat'
> => {
  const full = (relative: string): string => path.join(base.root, relative);
  return {
    exists: async (relative: string): Promise<boolean> => {
      try {
        await base.runtime.fs.lstat(full(relative));
        return true;
      } catch {
        return false;
      }
    },
    lstat: async (relative: string): Promise<Stats> => await base.runtime.fs.lstat(full(relative)),
    read: async (relative: string): Promise<string> => await base.runtime.fs.readFile(full(relative), 'utf8'),
    readlink: async (relative: string): Promise<string> => await base.runtime.fs.readlink(full(relative)),
    stat: async (relative: string): Promise<Stats> => await base.runtime.fs.stat(full(relative)),
  };
};

const makeFixture = (base: Ro<BaseFixture>, options: Ro<WriteFixtureOptions>): WriteFixture => ({
  ...makeContext(base, options),
  ...makeInputOperations(base),
  ...makeQueryOperations(base),
  root: base.root,
});

const withEnvFixture = async (
  run: (fixture: Ro<WriteFixture>) => void | Promise<void>,
  options: Ro<WriteFixtureOptions>,
): Promise<void> => {
  const temp: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-write-env-'));
  const root: string = path.join(temp, 'root');
  await fs.mkdir(root);
  const runtime = new TestRuntime(options.env?.(root) ?? {});
  runtime.addCleanup(async (): Promise<void> => {
    await fs.rm(temp, {
      force: true,
      recursive: true,
    });
  });
  try {
    const sandbox: Sandbox = await makeSandbox(runtime, root);
    await run(makeFixture({
      link: sandboxSupport.makeLink(runtime, root),
      root,
      runtime,
      sandbox,
      write: sandboxSupport.makeWriter(runtime, root),
    }, options));
  } finally {
    await runtime.dispose();
  }
};

/** Shared fixture, context, and invocation helpers for fs-write tool tests. */
export const writeFixtureSupport = {
  invoke: async <I>(
    tool: Ro<ToolSpec<I>>,
    fixture: Ro<WriteFixture>,
    input: Ro<I>,
  ): Promise<ToolResult> => await tool.run(
    fixture.ctx,
    input,
    {},
  ),
  mode: async (fixture: Ro<WriteFixture>, relative: string): Promise<number> => (await fixture.stat(relative)).mode
    % PERMISSION_MASK,
  text: (result: Ro<ToolResult>): string => result.stdout.toString('utf8'),
  withWriteFixture: async (
    run: (fixture: Ro<WriteFixture>) => void | Promise<void>,
    options: Ro<WriteFixtureOptions> = {},
  ): Promise<void> => {
    if (typeof options.env !== 'undefined') {
      await withEnvFixture(run, options);
      return;
    }
    await sandboxSupport.withSandbox(async (base): Promise<void> => {
      await run(makeFixture(base, options));
    });
  },
};
