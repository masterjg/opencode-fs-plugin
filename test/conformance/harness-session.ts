import * as fs from 'node:fs/promises';
import {
  applyFixture,
  type FixtureServer,
  resolveTokens,
  type RuntimeTokens,
  startFixtures,
} from './harness-fixtures.js';
import type {
  ConformanceCase,
  ConformanceManifest,
  ConformanceResult,
  FixtureOp,
} from './types.js';
import {
  createPermissionAccess,
  createRunner,
  executeRendered,
  type PermissionAccess,
  type PermissionAssertFn,
  sessionTool,
} from './harness-runner.js';
import { disposePluginSetup, setupPlugin } from './harness-plugin.js';
import {
  type FakeEditor,
  makePluginHarness,
  makeRoot,
  makeToolContext,
} from '../helpers.js';
import {
  jobIdOf,
  type RenderedResult,
  renderedResultOf,
} from './harness-values.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { runtimeRoots } from '../setup-runtime.js';

/** One started plugin instance used by conformance cases. */
export type ConformanceSession = Readonly<{
  cleanup: () => Promise<void>;
  editor: FakeEditor;
  root: string;
  run: (item: DeepReadonly<ConformanceCase>) => Promise<ConformanceResult>;
}>;

/** Request object for applying manifest fixtures. */
interface SetupRequest {
  readonly editor: DeepReadonly<FakeEditor>;
  readonly fixtures: readonly FixtureOp[];
  readonly root: string;
  readonly tokens: DeepReadonly<RuntimeTokens>;
}

/** Request object for building session cleanup. */
interface CleanupRequest {
  readonly dispose: unknown;
  readonly root: string;
  readonly servers: readonly FixtureServer[];
}

/**
 * Applies manifest fixtures and resolves their runtime tokens.
 *
 * @param request - Fixture setup request.
 * @returns Tokens after fixture execution.
 */
const applySetup = async (request: Readonly<SetupRequest>): Promise<RuntimeTokens> => {
  const tokens: RuntimeTokens = { ...request.tokens };
  await eachSequential(request.fixtures, async (fixture: DeepReadonly<FixtureOp>): Promise<void> => {
    if (fixture.op === 'tool') {
      await executeRendered(
        fixture.tool,
        resolveTokens(
          fixture.input,
          request.root,
          tokens,
        ),
        request.editor,
        makeToolContext(),
      );
      return;
    }
    if (fixture.op === 'job') {
      const handle: RenderedResult = renderedResultOf(
        await sessionTool(request.editor, fixture.tool).execute(
          { ...fixture.input, background: true },
          makeToolContext(),
        ),
      );
      tokens.job = jobIdOf(handle.content);
      await sessionTool(request.editor, 'job').execute({ id: tokens.job, wait: true }, makeToolContext());
      return;
    }
    await applyFixture(fixture, request.root);
  });
  return tokens;
};

/**
 * Builds the session cleanup closure.
 *
 * @param request - Cleanup request.
 * @returns Cleanup function.
 */
const createCleanup = (request: Readonly<CleanupRequest>): () => Promise<void> =>
  async function cleanup(): Promise<void> {
    disposePluginSetup(request.dispose);
    await eachSequential(request.servers, async (server: FixtureServer): Promise<void> => {
      await new Promise<void>((resolve): void => {
        server.close((): void => resolve());
      });
    });
    await fs.rm(request.root, { force: true, recursive: true });
  };

/**
 * Starts the plugin against a fresh root and applies the manifest fixtures.
 *
 * @param manifest - Tool manifest.
 * @returns The started session.
 */
export const createSession = async (manifest: DeepReadonly<ConformanceManifest>): Promise<ConformanceSession> => {
  const root: string = await makeRoot(`fs-conformance-${manifest.tool}-`);
  runtimeRoots().push(root);
  const harness = makePluginHarness(root, manifest.options === NO_VALUE ? {} : { ...manifest.options });
  const dispose: unknown = await setupPlugin(harness.context);
  const started = await startFixtures({
    enabled: manifest.server ?? false,
    tokens: {
      base: '',
      job: '',
      tlsBase: '',
    },
  });
  const tokens: RuntimeTokens = await applySetup({
    editor: harness.editor,
    fixtures: manifest.setup ?? [],
    root,
    tokens: started.tokens,
  });
  const permission: PermissionAccess = createPermissionAccess({
    current: () => harness.context.permission.assert,
    record: (request: PermissionAssertInput): void => {
      harness.permissionRequests.push(request);
    },
    requestCount: (): number => harness.permissionRequests.length,
    requestsFrom: (start: number): readonly PermissionAssertInput[] => harness.permissionRequests.slice(start),
    set: (assert: PermissionAssertFn): void => {
      harness.context.permission.assert = assert;
    },
  });
  const run = createRunner({
    editor: harness.editor,
    manifest,
    permission,
    root,
    tokens,
  });
  const cleanup = createCleanup({
    dispose,
    root,
    servers: started.servers,
  });
  return {
    cleanup,
    editor: harness.editor,
    root,
    run,
  };
};
