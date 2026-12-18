import type { PermissionAssertInput, PermissionGate } from "../src/core/permissions.js";
import type { DeepReadonly } from "../src/core/readonly.js";
import { getRuntime } from "../src/core/runtime.js";
import type { Sandbox } from "../src/core/sandbox.js";
import type { ToolResult, ToolSpec } from "../src/core/types.js";
import { prepareRun } from "./helpers.js";

/** One gated tool run with its recorded permission requests. */
export interface GatedRun {
  requests: PermissionAssertInput[];
  result?: ToolResult;
  error?: unknown;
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
export async function runGated<I>(
  spec: ToolSpec<I>,
  raw: I | unknown,
  sandbox: Sandbox,
  deny?: (request: PermissionAssertInput) => boolean,
  options: Readonly<{ signal?: AbortSignal }> = {},
): Promise<GatedRun> {
  const { input, requests, gateFor }: { input: I; requests: PermissionAssertInput[]; gateFor: (action: string) => PermissionGate } = prepareRun(spec, raw, sandbox, deny);
  try {
    const result: ToolResult = await spec.run(
      {
        sandbox,
        permission: gateFor(`fs_${spec.name}`),
        permissionFor: gateFor,
        concurrency: 4,
        signal: options.signal ?? new AbortController().signal,
        tmpdir: getRuntime().tmpdir(),
        commandPaths: [],
        commandEnvVars: {},
        commandEnvFiles: [],
      },
      input as DeepReadonly<I>,
      {},
    );
    return { requests, result };
  } catch (error: unknown) {
    return { requests, error };
  }
}
