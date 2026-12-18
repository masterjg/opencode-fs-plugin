import { invokeToolSpec, prepareRun } from "./helpers.js";
import type { PermissionAssertInput, PermissionGate } from "../src/core/permissions.js";
import type { ToolResult, ToolSpec } from "../src/core/types.js";
import type { DeepReadonly } from "../src/core/readonly.js";
import { getRuntime } from "../src/core/runtime.js";
import { magic4 } from "./magic-numbers.js";
import type { Sandbox } from "../src/core/sandbox.js";

/** One gated tool run with its recorded permission requests. */
export interface GatedRun {
  error?: unknown;
  requests: PermissionAssertInput[];
  result?: ToolResult;
}

/**
 * Runs a spec with a recording gate.
 *
 * @param spec - Tool spec.
 * @param raw - Raw input.
 * @param sandbox - Sandbox.
 * @param deny - Deny predicate.
 * @param options - Runtime options.
 * @returns The gated run.
 */
export const runGated = async function runGated<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  raw: unknown,
  sandbox: DeepReadonly<Sandbox>,
  deny?: (request: PermissionAssertInput) => ((boolean)),
  options: DeepReadonly<Readonly<{ signal?: AbortSignal }>> = {},
): ((Promise<GatedRun>)) {
  const { input, requests, gateFor }: { gateFor: (action: string) => ((PermissionGate)); input: I; requests: PermissionAssertInput[] } = prepareRun(spec, raw, sandbox, deny);
  try {
    const result: ToolResult = await invokeToolSpec(
      spec,
      {
        commandEnvFiles: [],
        commandEnvVars: {},
        commandPaths: [],
        concurrency: magic4,
        permission: gateFor(`fs_${spec.name}`),
        permissionFor: gateFor,
        sandbox,
        signal: options.signal ?? new AbortController().signal,
        tmpdir: getRuntime().tmpdir(),
      },
      input,
      {},
    );
    return { requests, result };
  } catch (error: unknown) {
    return { error, requests };
  }
};
