import * as path from 'node:path';
import { curlFetchSupport } from './curl-fetch-support.js';
import { expect } from 'vitest';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

interface BaseFixture {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface Fixture extends BaseFixture {
  readonly ctx: Ro<RunContext>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly permission: RecordingPermissionGate;
  readonly read: (relative: string) => Promise<string>;
}

interface FixtureOptions {
  readonly clearTimeout?: Runtime['clearTimeout'];
  readonly fetch?: Runtime['fetch'];
  readonly fs?: Readonly<Record<string, unknown>>;
  readonly now?: number;
  readonly randomBytes?: (size: number) => Buffer;
  readonly setTimeout?: (callback: () => void, ms?: number) => NodeJS.Timeout;
  readonly signal?: Ro<AbortSignal>;
}

interface ToolCalls<I> {
  readonly error: (input: Ro<I>) => Promise<Error>;
  readonly fail: (input: Ro<I>, expected: Readonly<Record<string, unknown>>) => Promise<void>;
  readonly invoke: (input: Ro<I>) => Promise<ToolResult>;
  readonly text: (input: Ro<I>) => Promise<string>;
}

const proxyFs = (
  base: Ro<Runtime['fs']>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime['fs']> => new Proxy(base, {
  get(target, property): unknown {
    if (typeof property === 'string' && property in overrides) {
      return Reflect.get(overrides, property);
    }
    return Reflect.get(target, property);
  },
});

const wrapRuntime = (base: Ro<Runtime>, options: Ro<FixtureOptions>): Ro<Runtime> => ({
  clearTimeout: options.clearTimeout ?? ((handle: Ro<NodeJS.Timeout | undefined>): void => {
    base.clearTimeout(handle);
  }),
  env: base.env,
  fetch: options.fetch ?? base.fetch,
  fs: typeof options.fs === 'undefined' ? base.fs : proxyFs(base.fs, options.fs),
  homedir: (): string => base.homedir(),
  now: (): number => options.now ?? base.now(),
  randomBytes: options.randomBytes ?? ((size: number): Buffer => base.randomBytes(size)),
  setTimeout: options.setTimeout ?? ((
    callback: () => void,
    ms?: number,
  ): NodeJS.Timeout => base.setTimeout(callback, ms)),
  tmpdir: (): string => base.tmpdir(),
  umask: (): number => base.umask(),
});

const makeFixture = (base: Ro<BaseFixture>, options: Ro<FixtureOptions>): Fixture => {
  const runtime: Ro<Runtime> = wrapRuntime(base.runtime, options);
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  const ctx: Ro<RunContext> = runContextSupport.create({
    permission,
    runtime,
    sandbox: base.sandbox,
    ...typeof options.signal === 'undefined' ? {} : { signal: options.signal },
  });
  return {
    ctx,
    mkdir: async (relative: string): Promise<string> => {
      const target: string = path.join(base.root, relative);
      await runtime.fs.mkdir(target, { recursive: true });
      return target;
    },
    permission,
    read: async (relative: string): Promise<string> => await runtime.fs.readFile(
      path.join(base.root, relative),
      'utf8',
    ),
    root: base.root,
    runtime,
    sandbox: base.sandbox,
    write: base.write,
  };
};

const withFixture = async (
  run: (fixture: Ro<Fixture>) => void | Promise<void>,
  options: Ro<FixtureOptions> = {},
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    await run(makeFixture(base, options));
  });
};

const invoke = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Ro<Fixture>,
  input: Ro<I>,
): Promise<ToolResult> => await tool.run(
  fixture.ctx,
  input,
  {},
);

const calls = <I>(tool: Ro<ToolSpec<I>>, fixture: Ro<Fixture>): ToolCalls<I> => {
  const run = async (input: Ro<I>): Promise<ToolResult> => await invoke(
    tool,
    fixture,
    input,
  );
  const error = async (input: Ro<I>): Promise<Error> => {
    try {
      await run(input);
    } catch (caught: unknown) {
      if (caught instanceof Error) {
        return caught;
      }
      return new Error('non-error rejection');
    }
    throw new Error('expected rejection');
  };
  return {
    error,
    fail: async (input: Ro<I>, expected: Readonly<Record<string, unknown>>): Promise<void> => {
      expect(await error(input)).toMatchObject(expected);
    },
    invoke: run,
    text: async (input: Ro<I>): Promise<string> => (await run(input)).stdout.toString('utf8'),
  };
};

/** Shared sandbox, runtime override, and invocation helpers for curl-system tests. */
export const curlSystemSupport = {
  calls,
  invoke,
  text: (result: Ro<ToolResult>): string => result.stdout.toString('utf8'),
  withFetch: async (
    responses: readonly Ro<Response>[],
    run: (
      fixture: Ro<Fixture>,
      scripted: Ro<ReturnType<typeof curlFetchSupport.scripted>>,
    ) => void | Promise<void>,
    options: Ro<FixtureOptions> = {},
  ): Promise<void> => {
    const script = curlFetchSupport.scripted(responses);
    await withFixture(async (fixture): Promise<void> => {
      await run(fixture, script);
    }, {
      ...options,
      fetch: script.fetch,
    });
  },
  withFixture,
};
