import * as path from 'node:path';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlToolCalls } from '@support/tools/system/network/curl-tool-calls.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';

type BaseFixture = SandboxFixture<Runtime>;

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

/**
 * Handles the wrap runtime operation.
 *
 * @param base The base input.
 * @param options The options input.
 * @returns The resulting value.
 */
const wrapRuntime = (base: Ro<Runtime>, options: Ro<FixtureOptions>): Ro<Runtime> => runtimeOverrideSupport.wrap(
  base,
  {
    ...typeof options.clearTimeout === 'undefined' ? {} : { clearTimeout: options.clearTimeout },
    ...typeof options.fetch === 'undefined' ? {} : { fetch: options.fetch },
    fs: typeof options.fs === 'undefined' ? base.fs : runtimeOverrideSupport.proxyFs(base.fs, options.fs),
    ...typeof options.now === 'undefined'
      ? {}
      : {
        /**
         * Implements the configured callback.
         *
         * @returns The resulting value.
         */
        now: (): number => options.now ?? base.now(),
      },
    ...typeof options.randomBytes === 'undefined' ? {} : { randomBytes: options.randomBytes },
    ...typeof options.setTimeout === 'undefined' ? {} : { setTimeout: options.setTimeout },
  },
);

/**
 * Creates the fixture.
 *
 * @param base The base input.
 * @param options The options input.
 * @returns The resulting value.
 */
const makeFixture = (base: Ro<BaseFixture>, options: Ro<FixtureOptions>): Fixture => {
  const runtime: Ro<Runtime> = wrapRuntime(base.runtime, options);
  const { ctx, permission } = runContextSupport.fixture({
    runtime,
    sandbox: base.sandbox,
    ...typeof options.signal === 'undefined' ? {} : { signal: options.signal },
  });
  return {
    ctx,
    link: base.link,

    /**
     * Handles the mkdir operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    mkdir: async (relative: string): Promise<string> => {
      const target: string = path.join(base.root, relative);
      await runtime.fs.mkdir(target, { recursive: true });
      return target;
    },
    permission,

    /**
     * Reads the configured value.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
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

/**
 * Handles the with fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withFixture = async (
  run: (fixture: Ro<Fixture>) => void | Promise<void>,
  options: Ro<FixtureOptions> = {},
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base): Promise<void> => await run(makeFixture(base, options)));
};

/**
 * Shared sandbox, runtime override, and invocation helpers for network and system tests.
 */
export const curlSystemSupport = {
  calls: curlToolCalls.calls,
  invoke: toolInvoker.invoke,
  text: toolInvoker.text,

  /**
   * Handles the with fetch operation.
   *
   * @param responses The responses input.
   * @param run The run input.
   * @param options The options input.
   */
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
