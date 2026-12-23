import type {
  ConformanceCase,
  ConformanceManifest,
  ConformanceResult,
} from './types.js';
import {
  executeRendered,
  type PermissionAccess,
  type PermissionWindow,
} from './harness-tools.js';
import {
  type FakeEditor,
  type FakeToolContext,
  makeToolContext,
} from '../helpers.js';
import {
  getRuntime,
  type Runtime,
  withRuntime,
} from '../../src/core/runtime.js';
import {
  resolveString,
  resolveTokens,
  type RuntimeTokens,
} from './harness-fixtures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RenderedResult } from './harness-values.js';

/** Request object for executing one conformance case. */
export type RunnerRequest = Readonly<{
  editor: DeepReadonly<FakeEditor>;
  manifest: DeepReadonly<ConformanceManifest>;
  permission: PermissionAccess;
  root: string;
  tokens: DeepReadonly<RuntimeTokens>;
}>;

const resolvedEnv = function resolvedEnv(request: Readonly<RunnerRequest>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(request.manifest.env ?? {}).map(
      ([key, value]: DeepReadonly<[string, string]>): [string, string] => [
        key,
        resolveString(value, { root: request.root, tokens: request.tokens }),
      ],
    ),
  );
};

const caseRuntime = function caseRuntime(request: Readonly<RunnerRequest>): Runtime | undefined {
  if (request.manifest.env === NO_VALUE) {
    return NO_VALUE;
  }
  const base: Runtime = getRuntime();
  return {
    ...base,
    env: {
      ...base.env,
      ...resolvedEnv(request),
    },
  };
};

const invokeCase = async function invokeCase(
  request: Readonly<RunnerRequest>,
  item: DeepReadonly<ConformanceCase>,
  context: DeepReadonly<FakeToolContext>,
): Promise<RenderedResult> {
  const resolved: unknown = resolveTokens(item.input, { root: request.root, tokens: request.tokens });
  if (item.pipeInput === NO_VALUE) {
    return await executeRendered(
      request.manifest.tool,
      resolved,
      request.editor,
      context,
    );
  }
  return await executeRendered(
    'pipe',
    {
      input: item.pipeInput,
      stages: [{ args: resolved, tool: request.manifest.tool }],
    },
    request.editor,
    context,
  );
};

/** Runs one case and normalizes its result or rejection. */
const runCase = async (
  request: Readonly<RunnerRequest>,
  item: DeepReadonly<ConformanceCase>,
): Promise<ConformanceResult> => {
  const permissionWindow: PermissionWindow = request.permission.begin(item.deny ?? false);
  const context: FakeToolContext = makeToolContext();
  try {
    const runtime: Runtime | undefined = caseRuntime(request);
    const invoke = async (): Promise<RenderedResult> => await invokeCase(
      request,
      item,
      context,
    );
    const rendered: RenderedResult = runtime === NO_VALUE ? await invoke() : await withRuntime(runtime, invoke);
    const { content, metadata } = rendered;
    return {
      content,
      metadata,
      outcome: { failure: { error: NO_VALUE, requests: permissionWindow.requests() }, rejected: false },
    };
  } catch (error: unknown) {
    return {
      content: '',
      metadata: {},
      outcome: { failure: { error, requests: permissionWindow.requests() }, rejected: true },
    };
  } finally {
    permissionWindow.restore();
  }
};

/** Binds a case runner to one session runtime. */
export const createRunner = function createRunner(
  request: Readonly<RunnerRequest>,
): (item: DeepReadonly<ConformanceCase>) => Promise<ConformanceResult> {
  return async (item: DeepReadonly<ConformanceCase>): Promise<ConformanceResult> => await runCase(request, item);
};
