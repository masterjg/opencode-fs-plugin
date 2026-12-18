import * as fs from "node:fs/promises";
import * as path from "node:path";
import { aroundEach, describe, expect, it, vi } from "vitest";
import { emptyState, violationState } from "./command-relay-support-violation-state.js";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { makeSandbox, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { namedKey28, namedKey29, namedKey59 } from "../named-keys.js";
import { type PreparedTarget, REJECTION_SCENARIOS, type RejectionScenario, type RequestCheck, VIOLATION_SCENARIOS, type ViolationScenario } from "./command-relay-support-violation-scenarios.js";
import { commandTool } from "../../src/tools/command.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { jsonRecordOf } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import type { Sandbox } from "../../src/core/sandbox.js";

type TestBody = () => Promise<void>;

vi.mock("procage", async (): Promise<Record<string, unknown>> => {
  const { Cage: cage } = await import("./command-relay-support-violation-cage.js");
  const { CapabilityGapError: gapError, POLICY_MOCK } = await import("./command-relay-support-violation-gap-policy.js");
  return { [namedKey28]: cage, [namedKey29]: gapError, [namedKey59]: POLICY_MOCK };
});

aroundEach(async (runTest: TestBody): Promise<void> => {
  const runtime = { ...getRuntime(), violationState: emptyState() };
  await withRuntime(runtime, runTest);
});

/**
 * Parses the tool stdout as JSON.
 *
 * @param result - Completed tool run.
 * @returns The parsed body.
 */
const parsed = function parsed(result: DeepReadonly<RunSpecResult<unknown>>): Record<string, unknown> {
  return jsonRecordOf(result.result.stdout.toString(), "command output");
};

/**
 * Runs `node -e ""` against a sandbox with `node` allowed.
 *
 * @param sb - Target sandbox.
 * @param extra - Additional run options.
 * @returns The tool result.
 */
const runNodeCommand = async function runNodeCommand(sb: DeepReadonly<Sandbox>, extra: DeepReadonly<RunSpecOptions> = {}): Promise<RunSpecResult<unknown>> {
  const input: { args: string[]; command: string } = { args: ["-e", ""], command: "node" };
  const options: RunSpecOptions = { allowCommands: ["node"], ...extra };
  return await runSpec(commandTool, input, sb, options);
};

/**
 * Asserts the optional external_directory request outcome for a scenario.
 *
 * @param result - Completed tool run.
 * @param requestCheck - Expected request shape.
 * @param prepared - Prepared target for the scenario.
 * @returns Nothing after the assertions pass.
 */
const checkRequest = function checkRequest(
  result: DeepReadonly<RunSpecResult<unknown>>,
  requestCheck: DeepReadonly<RequestCheck>,
  prepared: DeepReadonly<PreparedTarget>,
): void {
  const needle: string = requestCheck.needle(prepared);
  const granted: boolean = result.requests.some((request: DeepReadonly<PermissionAssertInput>): boolean =>
    request.action === "external_directory" && ((requestCheck.exact ?? false) ? request.resources.includes(needle) : request.resources.some((resource: string): boolean => resource.includes(needle))));
  expect(granted).toBe(requestCheck.granted);
};

/**
 * Exercises one violation scenario and applies its generic and optional checks.
 *
 * @param scenario - Scenario row.
 * @returns Nothing after the checks pass.
 */
const runViolationScenario = async function runViolationScenario(scenario: DeepReadonly<ViolationScenario>): Promise<void> {
  const prepared: PreparedTarget = await scenario.prepare();
  violationState().violations = scenario.violations(prepared.target);
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
  const result: DeepReadonly<RunSpecResult<unknown>> = await runNodeCommand(sb);
  const body: Record<string, unknown> = parsed(result);
  const paths: string[] = scenario.checks.external === "directory" ? [prepared.directory ?? ""] : [];
  expect(body.externalPaths).toEqual(paths);
  if (scenario.checks.sandboxBlocked !== NO_VALUE) {expect(body.sandboxBlocked).toBe(scenario.checks.sandboxBlocked);}
  if (scenario.checks.violationCount !== NO_VALUE) {expect(body.violations).toHaveLength(scenario.checks.violationCount);}
  if (scenario.checks.violation !== NO_VALUE) {expect(body.violations).toContainEqual(expect.objectContaining(scenario.checks.violation));}
  if (scenario.checks.request !== NO_VALUE) {checkRequest(result, scenario.checks.request, prepared);}
  expect(violationState().calls).toHaveLength(scenario.checks.calls);
};

/**
 * Applies one rejection scenario and checks the policy error and cage calls.
 *
 * @param scenario - Rejection row.
 * @returns Nothing after the checks pass.
 */
const runRejectionScenario = async function runRejectionScenario(scenario: DeepReadonly<RejectionScenario>): Promise<void> {
  scenario.arrange();
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
  const run: Promise<RunSpecResult<unknown>> = runNodeCommand(sb);
  await expect(run).rejects.toMatchObject({ code: "unsupported" });
  await expect(run).rejects.toThrow(/exec policy rejected/u);
  scenario.verify?.(violationState().calls);
};

/**
 * Asserts an abort before spawn fails as interrupted without a child.
 *
 * @returns Resolves once the assertions pass.
 */
const runAbortBeforeSpawn = async function runAbortBeforeSpawn(): Promise<void> {
  const controller: AbortController = new AbortController();
  violationState().abortInCage = controller;
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
  await expect(runNodeCommand(sb, { signal: controller.signal })).rejects.toMatchObject({ code: "interrupted" });
  expect(violationState()).toMatchObject({ closed: magic0, kill: magic0, spawns: magic0 });
};

/**
 * Asserts relay control startup failure falls back to networking off.
 *
 * @returns Resolves once the assertions pass.
 */
const runBlockedRelayStart = async function runBlockedRelayStart(): Promise<void> {
  const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox("fs-command-violation-");
  const blocker: string = path.join(root, "not-a-directory");
  await fs.writeFile(blocker, "x");
  const blockedTmp: string = path.join(blocker, "nested");
  const result: DeepReadonly<RunSpecResult<unknown>> = await withRuntime(
    { ...getRuntime(), tmpdir: (): string => blockedTmp },
    async (): Promise<RunSpecResult<unknown>> => await runNodeCommand(sb, { tmpdir: root }),
  );
  const body: Record<string, unknown> = parsed(result);
  expect(body).toMatchObject({ exitCode: magic0, network: false, networkMode: "disabled" });
  expect(body.networkReason).toMatch(/relay control server failed to start/u);
  expect(violationState().calls).toHaveLength(magic1);
  expect(violationState().calls[magic0]).not.toHaveProperty("relay_control_socket");
  expect(violationState().calls[magic0]).not.toHaveProperty("relay_run_id");
};

describe("command relay violation discovery", (): void => {
  for (const scenario of VIOLATION_SCENARIOS) {it(scenario.name, async (): Promise<void> => await runViolationScenario(scenario));}

  it("fails as interrupted when the abort arrived before the spawn", runAbortBeforeSpawn);

  for (const scenario of REJECTION_SCENARIOS) {it(scenario.name, async (): Promise<void> => await runRejectionScenario(scenario));}

  it.runIf(process.platform === "linux")("runs with networking off when the relay control server cannot start", runBlockedRelayStart);
});
