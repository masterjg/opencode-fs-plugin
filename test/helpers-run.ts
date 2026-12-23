import {
  deniedFor,
  permissionGate,
  recorderState,
  runDefaults,
  type RunDefaults,
  type RunSpecOptions,
  type RunSpecResult,
} from './helpers-run-options.js';
import type { PermissionAssertInput, PermissionGate } from '../src/core/permissions.js';
import type {
  RunContext,
  ToolResult,
  ToolSpec,
} from '../src/core/types.js';
import { type Runtime, withRuntime } from '../src/core/runtime.js';
import { commandPathsFor } from './helpers-node.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { NO_VALUE } from '../src/core/absent.js';
import { parseSchema } from '../src/core/schema.js';
import type { Sandbox } from '../src/core/sandbox.js';
import { toolResultOf } from './values.js';

export type { RunSpecOptions, RunSpecResult };

interface Stdio {
  stdin?: AsyncIterable<Buffer>;
}

interface RunInvocation<I> {
  readonly context: DeepReadonly<RunContext>;
  readonly input: I;
  readonly options: DeepReadonly<RunSpecOptions>;
  readonly stdio: DeepReadonly<Stdio>;
}

/** Parses input and prepares the recording gate factory. */
export const prepareRun = <I>(
  spec: DeepReadonly<ToolSpec<I>>,
  raw: unknown,
  sandbox: DeepReadonly<Sandbox>,
  deny?: (request: PermissionAssertInput) => boolean,
): {
  gateFor: (action: string) => PermissionGate;
  input: I;
  requests: PermissionAssertInput[];
} => {
  const input: I = parseSchema<I>(
    spec.schema,
    raw,
    `${spec.name} input`,
  );
  const { record, requests } = recorderState(deny);
  return {
    gateFor: (action: string): PermissionGate => permissionGate(
      sandbox,
      action,
      record,
    ),
    input,
    requests,
  };
};

/** Invokes a tool spec and validates the returned result. */
export const invokeToolSpec = async <I>(
  spec: DeepReadonly<ToolSpec<I>>,
  context: DeepReadonly<RunContext>,
  input: I,
  stdio: DeepReadonly<Stdio>,
): Promise<ToolResult> => {
  const raw: unknown = Reflect.apply(
    spec.run,
    NO_VALUE,
    [
      context,
      input,
      stdio,
    ],
  );
  return toolResultOf(await raw);
};

/** Assembles a run context from sandbox, gates, and options. */
export const runContextOf = (
  sandbox: DeepReadonly<Sandbox>,
  permission: DeepReadonly<PermissionGate>,
  permissionFor: (action: string) => PermissionGate,
  options: DeepReadonly<RunSpecOptions> = {},
): RunContext => {
  const defaults: RunDefaults = runDefaults(options);
  const commandPaths: readonly string[] = commandPathsFor(
    sandbox.root,
    options.commandPaths,
    options.grantNode ?? true,
  );
  return {
    ...defaults,
    commandPaths,
    permission,
    permissionFor,
    sandbox,
  };
};

const runWithRuntime = async function runWithRuntime<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  call: RunInvocation<I>,
  runtime: DeepReadonly<Runtime>,
): Promise<ToolResult> {
  return await withRuntime(
    runtime,
    async (): Promise<ToolResult> => await invokeToolSpec(
      spec,
      call.context,
      call.input,
      call.stdio,
    ),
  );
};

const runTool = async function runTool<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  call: RunInvocation<I>,
): Promise<ToolResult> {
  if (call.options.runtime === NO_VALUE) {
    return await invokeToolSpec(
      spec,
      call.context,
      call.input,
      call.stdio,
    );
  }
  return await runWithRuntime(
    spec,
    call,
    call.options.runtime,
  );
};

/** Runs one tool spec with recording permissions and options. */
export const runSpec = async <I>(
  spec: DeepReadonly<ToolSpec<I>>,
  rawInput: unknown,
  sandbox: DeepReadonly<Sandbox>,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<I>> => {
  const prepared = prepareRun(
    spec,
    rawInput,
    sandbox,
    deniedFor(options),
  );
  const call: RunInvocation<I> = {
    context: runContextOf(
      sandbox,
      prepared.gateFor(`fs_${spec.name}`),
      prepared.gateFor,
      options,
    ),
    input: prepared.input,
    options,
    stdio: options.stdin === NO_VALUE ? {} : { stdin: options.stdin },
  };
  return {
    commandPaths: call.context.commandPaths,
    input: prepared.input,
    requests: prepared.requests,
    result: await runTool(spec, call),
  };
};
