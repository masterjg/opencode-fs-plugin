import {
  getRuntime,
  withRuntime,
} from './runtime.js';
import {
  isBackgroundRequest,
  runBackgroundSpec,
} from './registration-run.js';
import {
  PermissionGate,
  type PermissionRule,
} from './permissions.js';
import {
  type RenderedResult,
  renderResult,
} from './format.js';
import type {
  ToolPromise,
  ToolResult,
} from './types.js';
import type { AnyTool } from '../tool-registry.js';
import { guarded } from './job-tool-run.js';
import { parseSchema } from './schema.js';
import type { RegistrationContext } from './registration-context.js';
import type { Ro } from './readonly.js';
import type { TSchema } from '@sinclair/typebox';

export type ToolExecutionContext = { readonly agent: string; readonly id: string }
  & { readonly messageID: string; readonly sessionID: string }
  & { readonly signal: Ro<AbortSignal> };
type ToolIdentity = { readonly agent: string; readonly id: string }
  & { readonly messageID: string; readonly sessionID: string };
const identityOf = (context: ToolExecutionContext): ToolIdentity => ({
  ...{ agent: context.agent, id: context.id },
  ...{ messageID: context.messageID, sessionID: context.sessionID },
});
const permissionGateFor = (
  identity: ToolIdentity,
  deps: Ro<RegistrationContext>,
): (action: string) => PermissionGate => (action: string): PermissionGate => new PermissionGate(
  identity,
  action,
  (full: string): string => deps.sandbox.resource(full),
  deps.assertPermission,
  async (): Promise<readonly PermissionRule[]> => await deps.permissionRules(identity),
);
interface SpecRunRequest {
  readonly deps: Ro<RegistrationContext>;
  readonly parsed: never;
  readonly permissionFor: (action: string) => PermissionGate;
  readonly signal: Ro<AbortSignal>;
  readonly spec: Ro<AnyTool>;
}
const runSpec = async function runSpec(request: SpecRunRequest): Promise<RenderedResult> {
  const {
    deps,
    parsed,
    permissionFor,
    signal,
    spec,
  } = request;
  const result: ToolResult = await withRuntime(
    getRuntime(),
    async (): ToolPromise => await spec.run(
      {
        ...{ commandEnvFiles: deps.commandEnvFiles, commandEnvVars: deps.commandEnvVars },
        ...{ commandPaths: deps.commandPaths, concurrency: deps.concurrency },
        ...{ permission: permissionFor(`fs_${spec.name}`), permissionFor },
        ...{ sandbox: deps.sandbox, signal },
        ...{ tmpdir: getRuntime().tmpdir() },
      },
      parsed,
      {},
    ),
  );
  return renderResult(result);
};
const runExecutedSpec = async (
  spec: Ro<AnyTool>,
  deps: Ro<RegistrationContext>,
  parsed: never,
  permissionFor: (action: string) => PermissionGate,
  context: ToolExecutionContext,
): Promise<RenderedResult> => {
  const request: unknown = parsed;
  if (isBackgroundRequest(request) && request.background === true) {
    return await runBackgroundSpec({
      context,
      jobs: deps.jobs,
      run: async (signal: Ro<AbortSignal>): Promise<RenderedResult> => await runSpec({
        deps,
        parsed,
        permissionFor,
        signal,
        spec,
      }),
      tool: spec.name,
    });
  }
  return await runSpec({
    deps,
    parsed,
    permissionFor,
    signal: context.signal,
    spec,
  });
};
export const executeSpecTool = async (
  spec: Ro<AnyTool>,
  deps: Ro<RegistrationContext>,
  schema: Ro<TSchema>,
  input: unknown,
  context: ToolExecutionContext,
): Promise<RenderedResult> => await guarded(async (): Promise<RenderedResult> => {
  const parsed: never = parseSchema<never>(
    schema,
    input,
    `${spec.name} input`,
  );
  const permissionFor = permissionGateFor(identityOf(context), deps);
  return await runExecutedSpec(
    spec,
    deps,
    parsed,
    permissionFor,
    context,
  );
});
