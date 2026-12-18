import * as os from "node:os";
import { type PermissionAssertInput, PermissionGate } from "../src/core/permissions.js";
import type { RunContext, ToolResult, ToolSpec } from "../src/core/types.js";
import { type Runtime, withRuntime } from "../src/core/runtime.js";
import { commandPathsFor } from "./helpers-node.js";
import type { DeepReadonly } from "../src/core/readonly.js";
import type { EnvFileSource } from "../src/core/env-file.js";
import { magic4 } from "./magic-numbers.js";
import { NO_VALUE } from "../src/core/absent.js";
import { parseSchema } from "../src/core/schema.js";
import type { Sandbox } from "../src/core/sandbox.js";
import { toolResultOf } from "./values.js";

export interface RunSpecOptions {
  /** Executables allowed by the mocked fs_command permission, when set. */
  allowCommands?: readonly string[];
  /** Resolved env-file sources, as produced by the plugin option resolver. */
  commandEnvFiles?: readonly EnvFileSource[];
  /** Extra child environment entries, as resolved by the plugin option. */
  commandEnvVars?: Readonly<Record<string, string>>;
  /** Canonical trusted executable directories, as resolved by the plugin option. */
  commandPaths?: readonly string[];
  concurrency?: number;
  deny?: boolean;
  /** Reject only the removed fs_exec_network action; it must not affect a run. */
  denyLegacyNetwork?: boolean;
  /** Reject only fs_command_network, leaving the tool's own permissions allowed. */
  denyNetwork?: boolean;
  /**
   * Add the running Node install prefix to the trusted command roots.
   *
   * Enabled by default so the same Node the plugin uses can load its runtime
   * libraries. Disable it only for tests that inspect the spawn environment
   * without executing the child.
   */
  grantNode?: boolean;
  /** Runtime override for filesystem, environment, fetch and clock access. */
  runtime?: Runtime;
  signal?: AbortSignal;
  stdin?: AsyncIterable<Buffer>;
  tmpdir?: string;
}

export interface RunSpecResult<I> {
  /** Trusted command roots resolved for this run. */
  commandPaths: readonly string[];
  input: I;
  requests: PermissionAssertInput[];
  result: ToolResult;
}

interface RunDefaults {
  commandEnvFiles: readonly EnvFileSource[];
  commandEnvVars: Readonly<Record<string, string>>;
  concurrency: number;
  signal: AbortSignal;
  tmpdir: string;
}

/**
 * Fills in the context fields a run leaves optional.
 *
 * @param options - Caller-provided run overrides.
 * @returns The resolved context defaults.
 */
const runDefaults = function runDefaults(options: DeepReadonly<RunSpecOptions>): RunDefaults {
  const concurrency: number = options.concurrency ?? magic4;
  const tmpdir: string = options.tmpdir ?? os.tmpdir();
  const signal: AbortSignal = options.signal ?? new AbortController().signal;
  return {
    commandEnvFiles: options.commandEnvFiles ?? [],
    commandEnvVars: options.commandEnvVars ?? {},
    concurrency,
    signal,
    tmpdir,
  };
};

/**
 * Builds a permission gate bound to one sandbox.
 *
 * @param sandbox - Target sandbox.
 * @param action - Permission action.
 * @param assertPermission - Request recorder.
 * @returns The gate.
 */
const permissionGate = function permissionGate(
  sandbox: DeepReadonly<Sandbox>,
  action: string,
  assertPermission: (request: PermissionAssertInput) => Promise<void>,
): PermissionGate {
  return new PermissionGate(
    { agent: "worker", id: "call_test", messageID: "msg_test", sessionID: "ses_test" },
    action,
    (full: string) : string => sandbox.resource(full),
    assertPermission,
  );
};

/**
 * Parses input and builds a recording permission gate for one run.
 *
 * @param spec - Tool under test.
 * @param raw - Raw tool input.
 * @param sandbox - Target sandbox.
 * @param deny - Optional request rejection predicate.
 * @returns Parsed input, request log and gate factory.
 */
export const prepareRun = function prepareRun<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  raw: unknown,
  sandbox: DeepReadonly<Sandbox>,
  deny?: (request: PermissionAssertInput) => boolean,
): { gateFor: (action: string) => PermissionGate; input: I; requests: PermissionAssertInput[] } {
  const input: I = parseSchema<I>(spec.schema, raw, `${spec.name} input`);
  const requests: PermissionAssertInput[] = [];
  const assertPermission: (request: PermissionAssertInput) => Promise<void> = async (request: PermissionAssertInput): Promise<void> => { await Promise.resolve();
    requests.push(request);
    if (deny !== NO_VALUE && deny(request)) {throw new Error("permission denied by test");}
  };
  return { gateFor: (action: string): PermissionGate => permissionGate(sandbox, action, assertPermission), input, requests };
};

type DenialRule = (options: DeepReadonly<RunSpecOptions>, action: string) => boolean;

const DENIAL_RULES: readonly DenialRule[] = [
  (options: DeepReadonly<RunSpecOptions>) : boolean => options.deny ?? false,
  (options: DeepReadonly<RunSpecOptions>, action: string) : boolean => (options.denyNetwork ?? false) && action === "fs_command_network",
  (options: DeepReadonly<RunSpecOptions>, action: string) : boolean => (options.denyLegacyNetwork ?? false) && action === "fs_exec_network",
];

/**
 * Applies the configured denial rules to a permission request.
 *
 * @param options - Run options.
 * @param action - Permission action.
 * @param resources - Requested resources.
 * @returns True when the request must be denied.
 */
const denied = function denied(options: DeepReadonly<RunSpecOptions>, action: string, resources: readonly string[]): boolean {
  if (DENIAL_RULES.some((rule: DenialRule) : boolean => rule(options, action))) {return true;}
  if (action !== "fs_command" || options.allowCommands === NO_VALUE) {return false;}
  const allowed: readonly string[] = options.allowCommands;
  return resources.some((resource: string) : boolean => !allowed.includes(resource));
};

/**
 * Invokes one tool spec with a parsed input.
 *
 * @param spec - Tool under test.
 * @param context - Run context.
 * @param input - Parsed input.
 * @param stdio - Stdio stream settings.
 * @returns The validated tool result.
 */
export const invokeToolSpec = async function invokeToolSpec<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  context: DeepReadonly<RunContext>,
  input: I,
  stdio: DeepReadonly<{ stdin?: AsyncIterable<Buffer> }>,
): Promise<ToolResult> {
  const raw: unknown = Reflect.apply(spec.run, NO_VALUE, [context, input, stdio]);
  return toolResultOf(await raw);
};

/**
 * Runs a tool spec against a sandbox with a recorded permission gate.
 *
 * @param spec - Tool under test.
 * @param rawInput - Raw tool input.
 * @param sandbox - Target sandbox.
 * @param options - Run options.
 * @returns Parsed input, requests, command roots and result.
 */
export const runSpec = async function runSpec<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  rawInput: unknown,
  sandbox: DeepReadonly<Sandbox>,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<I>> {
  const { input, requests, gateFor }: { gateFor: (action: string) => PermissionGate; input: I; requests: PermissionAssertInput[] } = prepareRun(
    spec,
    rawInput,
    sandbox,
    (request: PermissionAssertInput) : boolean => denied(options, request.action, request.resources),
  );
  const gate: PermissionGate = gateFor(`fs_${spec.name}`);
  const commandPaths: readonly string[] = commandPathsFor(sandbox.root, options.commandPaths, options.grantNode ?? true);
  const defaults: RunDefaults = runDefaults(options);
  const context: RunContext = { ...defaults, commandPaths, permission: gate, permissionFor: gateFor, sandbox };
  const stdio: { stdin?: AsyncIterable<Buffer> } = options.stdin === NO_VALUE ? {} : { stdin: options.stdin };
  const result: ToolResult = options.runtime === NO_VALUE
    ? await invokeToolSpec(spec, context, input, stdio)
    : await withRuntime(options.runtime, async (): Promise<ToolResult> => await invokeToolSpec(spec, context, input, stdio));
  return { commandPaths, input, requests, result };
};
