import * as fs from 'node:fs/promises';
import {
  applyFixture,
  type FixtureServer,
  resolveTokens,
  type RuntimeTokens,
  type StartedFixtures,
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
  executeRendered,
  type PermissionAccess,
  type PermissionAssertFn,
  sessionTool,
} from './harness-tools.js';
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
import { createRunner } from './harness-runner.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { runtimeRoots } from '../setup-runtime.js';

type Harness = ReturnType<typeof makePluginHarness>;

/** One started plugin instance used by conformance cases. */
export type ConformanceSession = Readonly<{
  cleanup: () => Promise<void>;
  editor: DeepReadonly<FakeEditor>;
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

interface SessionRuntime {
  readonly dispose: unknown;
  readonly harness: Harness;
  readonly root: string;
  readonly started: StartedFixtures;
}

/** Applies manifest fixtures and resolves their runtime tokens. */
const applySetup = async (request: Readonly<SetupRequest>): Promise<RuntimeTokens> => {
  const tokens: RuntimeTokens = { ...request.tokens };
  await eachSequential(request.fixtures, async (fixture: DeepReadonly<FixtureOp>): Promise<void> => {
    if (fixture.op === 'tool') {
      await executeRendered(
        fixture.tool,
        resolveTokens(fixture.input, { root: request.root, tokens }),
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

/** Builds the session cleanup closure. */
const createCleanup = function createCleanup(request: Readonly<CleanupRequest>): () => Promise<void> {
  return async (): Promise<void> => {
    disposePluginSetup(request.dispose);
    await eachSequential(request.servers, async (server: FixtureServer): Promise<void> => {
      await new Promise<void>((resolve): void => {
        server.close((): void => resolve());
      });
    });
    await fs.rm(request.root, { force: true, recursive: true });
  };
};

const startSessionRuntime = async function startSessionRuntime(
  manifest: DeepReadonly<ConformanceManifest>,
): Promise<SessionRuntime> {
  const root: string = await makeRoot(`fs-conformance-${manifest.tool}-`);
  runtimeRoots().push(root);
  const harness: Harness = makePluginHarness(root, manifest.options === NO_VALUE ? {} : { ...manifest.options });
  const dispose: unknown = await setupPlugin(harness.context);
  const started: StartedFixtures = await startFixtures({
    enabled: manifest.server ?? false,
    tokens: {
      base: '',
      job: '',
      tlsBase: '',
    },
  });
  return {
    dispose,
    harness,
    root,
    started,
  };
};

const collectSession = function collectSession(
  runtime: DeepReadonly<SessionRuntime>,
  manifest: DeepReadonly<ConformanceManifest>,
  permission: DeepReadonly<PermissionAccess>,
  tokens: DeepReadonly<RuntimeTokens>,
): ConformanceSession {
  const run = createRunner({
    editor: runtime.harness.editor,
    manifest,
    permission,
    root: runtime.root,
    tokens,
  });
  const cleanup = createCleanup({
    dispose: runtime.dispose,
    root: runtime.root,
    servers: runtime.started.servers,
  });
  return {
    cleanup,
    editor: runtime.harness.editor,
    root: runtime.root,
    run,
  };
};

/** Starts the plugin against a fresh root and applies the manifest fixtures. */
export const createSession = async function createSession(
  manifest: DeepReadonly<ConformanceManifest>,
): Promise<ConformanceSession> {
  const runtime: SessionRuntime = await startSessionRuntime(manifest);
  const tokens: RuntimeTokens = await applySetup({
    editor: runtime.harness.editor,
    fixtures: manifest.setup ?? [],
    root: runtime.root,
    tokens: runtime.started.tokens,
  });
  const permissionRequests: PermissionAssertInput[] = runtime.harness.permissionRequests;
  const permission: PermissionAccess = createPermissionAccess({
    current: () => runtime.harness.context.permission.assert,
    record: (request: PermissionAssertInput): void => {
      permissionRequests.push(request);
    },
    requestCount: (): number => permissionRequests.length,
    requestsFrom: (start: number): readonly PermissionAssertInput[] => permissionRequests.slice(start),
    set: (assert: PermissionAssertFn): void => {
      runtime.harness.context.permission.assert = assert;
    },
  });
  return collectSession(
    runtime,
    manifest,
    permission,
    tokens,
  );
};
