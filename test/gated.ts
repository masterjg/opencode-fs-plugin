import type { PermissionAssertInput, PermissionGate } from "../src/core/permissions.js";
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
 * Runs a tool spec with a recording permission gate.
 *
 * @param spec - Tool under test.
 * @param raw - Raw tool input.
 * @param sandbox - Target sandbox.
 * @param deny - Optional predicate that rejects matching requests.
 * @param options - Runtime options.
 * @returns The run result or error, plus every permission request.
 */
export async function runGated<I>(
  spec: ToolSpec<I>,
  raw: unknown,
  sandbox: Sandbox,
  deny?: (request: PermissionAssertInput) => boolean,
  options: { signal?: AbortSignal } = {},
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
      },
      input,
      {},
    );
    return { requests, result };
  } catch (error: unknown) {
    return { requests, error };
  }
}
