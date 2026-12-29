import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { Stats } from 'node:fs';
import { TestRuntime } from '@support/test-runtime.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture.js';
import { toolBinder as writeToolBinder } from '@support/tools/filesystem/write/tool-binder.js';

const PERMISSION_MASK = 4096;

interface WriteFixtureOptions {
  readonly concurrency?: number;
  readonly env?: (root: string) => Readonly<Record<string, string | undefined>>;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
  readonly sandboxOverrides?: Readonly<Record<string, unknown>>;
}

type BaseFixture = SandboxFixture;

const makeSandbox = async (runtime: Ro<TestRuntime>, root: string): Promise<Sandbox> => {
  const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
  return await factory.create(root);
};

const makeContext = (
  base: Ro<BaseFixture>,
  options: Ro<WriteFixtureOptions>,
): Pick<WriteFixture, 'ctx' | 'permission' | 'runtime' | 'sandbox'> => {
  const runtime: Ro<Runtime> = runtimeOverrideSupport.withOverrides(base.runtime, options.runtimeOverrides);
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
    mkdir: sandboxSupport.makeMkdir(base.runtime, base.root),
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

const seedAlpha = async (fixture: Ro<WriteFixture>): Promise<string> => await fixture.write('alpha.txt', 'alpha');
const rejects = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Ro<WriteFixture>,
  input: NoInfer<Ro<I>>,
  code: string,
): Promise<void> => await writeToolBinder.bind(fixture, tool).rejects(input, code);
type FixtureRun = (fixture: Ro<WriteFixture>) => void | Promise<void>;

const withWriteFixture = async (
  run: FixtureRun,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => {
  if (typeof options.env !== 'undefined') {
    await withEnvFixture(run, options);
    return;
  }
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    await run(makeFixture(base, options));
  });
};

const withAlphaFixture = async (
  run: FixtureRun,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => {
  await withWriteFixture(async (fixture): Promise<void> => {
    await seedAlpha(fixture);
    await run(fixture);
  }, options);
};

const rejectsInAlpha = async <I>(
  tool: Ro<ToolSpec<I>>,
  input: NoInfer<Ro<I>>,
  code: string,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => await withAlphaFixture(async (fixture): Promise<void> => {
  await rejects(
    tool,
    fixture,
    input,
    code,
  );
}, options);

/** Shared fixture, context, and invocation helpers for filesystem write tool tests. */
export const fixtureSupport = {
  bind: writeToolBinder.bind,
  invoke: toolInvoker.invoke,
  mode: async (fixture: Ro<WriteFixture>, relative: string): Promise<number> => (await fixture.stat(relative)).mode
    % PERMISSION_MASK,
  rejects,
  rejectsInAlpha,
  text: toolInvoker.text,
  withAlpha: withAlphaFixture,
  withWriteFixture,
};
