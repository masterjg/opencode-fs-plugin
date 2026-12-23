import { getRuntime, withRuntime } from './runtime.js';
import { isBackgroundRequest, runBackgroundSpec } from './registration-run.js';
import { type RenderedResult, renderResult } from './format.js';
import type { AnyTool } from '../tool-registry.js';
import type { DeepReadonly } from './readonly.js';
import { guarded } from './job-tool-run.js';
import { parseSchema } from './schema.js';
import {
  PermissionGate,
} from './permissions.js';
import type { RegistrationContext } from './registration-context.js';
import type { ToolResult } from './types.js';
import type { TSchema } from '@sinclair/typebox';

/** Host tool execution context passed to one tool call. */
export interface ToolExecutionContext {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
  readonly signal: DeepReadonly<AbortSignal>;
}

interface ToolIdentity {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
}

/**
 * Reads the permission identity from the execution context.
 * @param context - Tool execution context.
 * @returns Permission identity.
 */
const identityOf = (context: ToolExecutionContext): ToolIdentity => ({
  agent: context.agent,
  id: context.id,
  messageID: context.messageID,
  sessionID: context.sessionID,
});

/**
 * Builds the per-tool permission gate factory.
 * @param identity - Tool permission identity.
 * @param deps - Registration dependencies.
 * @returns Gate factory for action names.
 */
const permissionGateFor = (
  identity: ToolIdentity,
  deps: DeepReadonly<RegistrationContext>,
): (action: string) => PermissionGate => (action: string): PermissionGate => new PermissionGate(
  identity,
  action,
  (full: string): string => deps.sandbox.resource(full),
  deps.assertPermission,
);

/**
 * Runs one tool spec with its runtime and permission context.
 * @param spec - Tool specification.
 * @param deps - Registration dependencies.
 * @param parsed - Parsed tool input.
 * @param permissionFor - Permission gate factory.
 * @param signal - Call cancellation signal.
 * @returns The rendered tool result.
 */
const runSpec = async (
  spec: DeepReadonly<AnyTool>,
  deps: DeepReadonly<RegistrationContext>,
  parsed: never,
  permissionFor: (action: string) => PermissionGate,
  signal: DeepReadonly<AbortSignal>,
): Promise<RenderedResult> => {
  const result: ToolResult = await withRuntime(
    getRuntime(),
    async (): Promise<ToolResult> => await spec.run(
      {
        commandEnvFiles: deps.commandEnvFiles,
        commandEnvVars: deps.commandEnvVars,
        commandPaths: deps.commandPaths,
        concurrency: deps.concurrency,
        permission: permissionFor(`fs_${spec.name}`),
        permissionFor,
        sandbox: deps.sandbox,
        signal,
        tmpdir: getRuntime().tmpdir(),
      },
      parsed,
      {},
    ),
  );
  return renderResult(result);
};

/**
 * Dispatches one parsed spec call as foreground or background.
 * @param spec - Tool specification.
 * @param deps - Registration dependencies.
 * @param parsed - Parsed tool input.
 * @param permissionFor - Permission gate factory.
 * @param context - Tool execution context.
 * @returns The rendered result.
 */
const runExecutedSpec = async (
  spec: DeepReadonly<AnyTool>,
  deps: DeepReadonly<RegistrationContext>,
  parsed: never,
  permissionFor: (action: string) => PermissionGate,
  context: ToolExecutionContext,
): Promise<RenderedResult> => {
  const request: unknown = parsed;
  if (isBackgroundRequest(request) && request.background === true) {
    return await runBackgroundSpec({
      context,
      jobs: deps.jobs,
      run: async (signal: DeepReadonly<AbortSignal>): Promise<RenderedResult> => await runSpec(
        spec,
        deps,
        parsed,
        permissionFor,
        signal,
      ),
      tool: spec.name,
    });
  }
  return await runSpec(
    spec,
    deps,
    parsed,
    permissionFor,
    context.signal,
  );
};

/**
 * Parses input and runs one registered tool spec.
 * @param spec - Tool specification.
 * @param deps - Registration dependencies.
 * @param schema - Extended input schema.
 * @param input - Raw tool input.
 * @param context - Tool execution context.
 * @returns The rendered result.
 */
export const executeSpecTool = async (
  spec: DeepReadonly<AnyTool>,
  deps: DeepReadonly<RegistrationContext>,
  schema: DeepReadonly<TSchema>,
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
