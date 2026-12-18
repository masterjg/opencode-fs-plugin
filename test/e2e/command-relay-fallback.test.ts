import * as fs from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type CageCall, state } from "./command-relay-support-fallback-state.js";
import { jsonRecordOf, stringOf } from "../values.js";
import { magic0, magic0n, magic0xffffffffffffffffn, magic1, magic2 } from "../magic-numbers.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";
import { namedKey136, namedKey137, namedKey28, namedKey29, namedKey59 } from "../named-keys.js";
import { commandTool } from "../../src/tools/command.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import type { Sandbox } from "../../src/core/sandbox.js";

vi.mock("procage", async (): Promise<Record<string, unknown>> => {
  const { Cage: cage } = await import("./command-relay-support-fallback-cage.js");
  const { CapabilityGapError: gapError, POLICY_MOCK } = await import("./command-relay-support-fallback-gap-policy.js");
  return { [namedKey28]: cage, [namedKey29]: gapError, [namedKey59]: POLICY_MOCK };
});

beforeEach((): void => {
  state.calls.length = magic0;
  state.socketExisted.length = magic0;
  state.docs.length = magic0;
  state.spawns = magic0;
  state.closed = magic0;
});

/**
 * Runs the command tool on a fresh sandbox with only node allowed.
 *
 * @returns The tool result.
 */
const launchFallback = async function launchFallback(): Promise<RunSpecResult<unknown>> {
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-relay-fallback-");
  return await runSpec(
    commandTool,
    { args: ["-e", "process.stdout.write('ignored')"], command: "node" },
    sb,
    { allowCommands: ["node"] },
  );
};

/**
 * Asserts the fallback output body.
 *
 * @param result - Completed command run.
 * @returns Nothing after the assertions pass.
 */
const assertFallbackBody = function assertFallbackBody(result: DeepReadonly<RunSpecResult<unknown>>): void {
  const body: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), "fallback output");
  expect(body).toMatchObject({ exitCode: magic0, network: false, networkMode: "disabled", stdout: "fallback" });
  expect(body.networkReason).toMatch(/net-relay/u);
};

/**
 * Returns the first recorded cage call.
 *
 * @returns The first call.
 */
const firstCall = function firstCall(): DeepReadonly<CageCall> {
  const first: DeepReadonly<CageCall> | undefined = state.calls[magic0];
  if (first === NO_VALUE) {throw new Error("missing first cage call");}
  return first;
};

/**
 * Asserts the first cage call carried the relay endpoint and run id.
 *
 * @param first - First cage call.
 * @returns Nothing after the assertions pass.
 */
const assertRelayEndpoint = function assertRelayEndpoint(first: DeepReadonly<CageCall>): void {
  const socket: string = stringOf(first[namedKey136], namedKey136);
  const runIdText: string = stringOf(first[namedKey137], namedKey137);
  expect(socket).toEqual(expect.any(String));
  expect(runIdText).toEqual(expect.stringMatching(/^\d+$/u));
  expect(state.socketExisted[magic0]).toBe(true);
  const runId: bigint = BigInt(runIdText);
  expect(runId).toBeGreaterThanOrEqual(magic0n);
  expect(runId).toBeLessThanOrEqual(magic0xffffffffffffffffn);
};

/**
 * Asserts the second cage call dropped relay options.
 *
 * @returns Nothing after the assertions pass.
 */
const assertSecondCall = function assertSecondCall(): void {
  const second: DeepReadonly<CageCall> | undefined = state.calls[magic1];
  if (second === NO_VALUE) {throw new Error("missing second cage call");}
  expect(second).not.toHaveProperty(namedKey136);
  expect(Object.hasOwn(second, namedKey137)).toBe(false);
};

/**
 * Asserts both attempts lowered networking-off policies.
 *
 * @param first - First cage call.
 * @returns Nothing after the assertions pass.
 */
const assertPolicies = function assertPolicies(first: DeepReadonly<CageCall>): void {
  expect(state.docs).toHaveLength(magic2);
  for (const doc of state.docs) {
    expect(doc.net).toBe("none");
    expect(doc.ipc?.unix_sockets).toEqual([]);
  }
  expect(Object.hasOwn(first, "relay_dns_upstream")).toBe(false);
  expect(first).not.toHaveProperty("relay_resolv_conf");
};

/**
 * Asserts child cleanup and that no network request was recorded.
 *
 * @param result - Completed command run.
 * @param first - First cage call.
 * @returns Resolves once the assertions pass.
 */
const assertCleanup = async function assertCleanup(result: DeepReadonly<RunSpecResult<unknown>>, first: DeepReadonly<CageCall>): Promise<void> {
  expect(state.spawns).toBe(magic1);
  expect(state.closed).toBe(magic1);
  await expect(fs.access(stringOf(first[namedKey136], namedKey136))).rejects.toThrow();
  const granted: boolean = result.requests.some((request: PermissionAssertInput): boolean => request.action === "fs_command_network");
  expect(granted).toBe(false);
};

describe("command relay fallback", (): void => {
  /**
   * Starts the relay first and retries with networking disabled.
   *
   * @returns Nothing.
   */
  const startsRelayFirst = async function startsRelayFirst(): Promise<void> {
    const result: RunSpecResult<unknown> = await launchFallback();
    assertFallbackBody(result);
    expect(state.calls).toHaveLength(magic2);
    const first: DeepReadonly<CageCall> = firstCall();
    assertRelayEndpoint(first);
    assertSecondCall();
    assertPolicies(first);
    await assertCleanup(result, first);
  };

  it("starts the relay first, then retries with networking disabled on an unsupported backend", startsRelayFirst);
});
