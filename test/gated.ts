import { PermissionGate, type PermissionAssertInput } from "../src/core/permissions.js";
import { getRuntime } from "../src/core/runtime.js";
import { parseSchema } from "../src/core/schema.js";
import type { Sandbox } from "../src/core/sandbox.js";
import type { ToolResult, ToolSpec } from "../src/core/types.js";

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
  const input: I = parseSchema<I>(
    spec.schema,
    raw,
    `${spec.name} input`,
  );
  const requests: PermissionAssertInput[] = [];
  /**
   * Records requests and rejects when the deny predicate matches.
   *
   * @param request - Permission request.
   * @returns Resolves when allowed.
   */
  const assertPermission: (request: PermissionAssertInput) => Promise<void> = async (request: PermissionAssertInput): Promise<void> => {
    requests.push(request);
    if (deny?.(request) === true) throw new Error("permission denied by test");
  };
  /**
   * Builds a permission gate for one action.
   *
   * @param action - Permission action.
   * @returns The gate.
   */
  const gateFor: (action: string) => PermissionGate = (action: string): PermissionGate =>
    new PermissionGate(
      {
        sessionID: "ses_test",
        agent: "worker",
        messageID: "msg_test",
        id: "call_test",
      },
      action,
      (full: string) : string => sandbox.resource(full),
      assertPermission,
    );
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
