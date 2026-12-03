import { aroundEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { makeSandbox, makeOutside, runSpec, type RunSpecOptions } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";

interface ViolationLike {
  pid: number;
  process: string;
  operation: string;
  target: string | null;
  deniedBy: string;
  repeats: number;
  message: string;
}

interface MockState {
  violations: ViolationLike[];
  abortInCage?: AbortController;
  rejectCage?: boolean;
  gapOnFirst?: boolean;
  kill: number;
  closed: number;
  spawns: number;
  calls: Record<string, unknown>[];
}

vi.mock("procage", async () => {
  const runtimeApi = await import("../../src/core/runtime.js");

  /**
   * Returns the current test's violation mock state.
   *
   * @returns The per-test state.
   */
  function runtimeState(): MockState {
    return (runtimeApi.getRuntime() as ViolationRuntime).violationState;
  }

  /** Capability gap error with its reported constructs. */
  class CapabilityGapError extends Error {
    /**
     * Stores the message and the gaps as a parameter property.
     *
     * @param message - Gap summary.
     * @param gaps - Reported constructs.
     */
    constructor(message: string, public readonly gaps: { construct: string; kind: string }[]) {
      super(message);
    }
  }

  const relayGap: { construct: string; kind: string } = { construct: "net-relay", kind: "unsupported" };
  const policyDocument: { fs: never[]; net: string; ipc: { unix_sockets: never[] } } = {
    ipc: { unix_sockets: [] },
    net: "none",
    fs: [],
  };

  const Policy: {
    preset: () => { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } };
    fromJSON: () => Record<string, never>;
  } = {
    fromJSON: (): Record<string, never> => ({}),
    preset: (): { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } } => ({
      toJSON: (): { fs: never[]; net: string; ipc: { unix_sockets: never[] } } => policyDocument,
    }),
  };

  /** Cage mock that applies the configured construction failure mode. */
  class Cage {
    /**
     * Records the options and optionally fails or aborts during construction.
     *
     * @param _policy - Ignored policy document.
     * @param options - Cage options passed by the tool.
     */
    constructor(_policy: unknown, options?: Record<string, unknown>) {
      const current: MockState = runtimeState();
      current.calls.push(options ?? {});
      const firstAttempt: boolean = current.calls.length === 1;
      if (firstAttempt && current.gapOnFirst === true) {
        throw new CapabilityGapError("capability gaps: net-relay unsupported", [relayGap]);
      }
      if (current.rejectCage === true) throw new Error("bad policy");
      current.abortInCage?.abort();
    }

    /**
     * Yields a child handle whose hooks reflect the configured state.
     *
     * @returns The mocked child handle.
     */
    async spawn() {
      const current: MockState = runtimeState();
      current.spawns += 1;
      return {
        violations: async () : Promise<ViolationLike[]> => current.violations,
        output: async () : Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: false; }> => ({
          timedOut: false,
          signal: null,
          exitCode: 0,
          stderr: Buffer.alloc(0),
          stdout: Buffer.alloc(0),
        }),
        close: () : void => {
          current.closed += 1;
        },
        kill: () : void => {
          current.kill += 1;
        },
      };
    }
  }

  const procageMock = { Policy, Cage, CapabilityGapError };
  return procageMock;
});

interface ViolationRuntime extends Runtime {
  violationState: MockState;
}

/**
 * Builds a fresh mock state for one test.
 *
 * @returns The initial state.
 */
const emptyState = (): MockState => ({ calls: [], kill: 0, closed: 0, spawns: 0, violations: [] });

aroundEach((runTest: () => Promise<void>) : Promise<void> =>
  withRuntime(
    { ...getRuntime(), violationState: emptyState() } as ViolationRuntime,
    runTest,
  ));

/**
 * Returns the current test's violation mock state.
 *
 * @returns The per-test state.
 */
function state(): MockState {
  const { violationState }: ViolationRuntime = getRuntime() as ViolationRuntime;
  return violationState;
}

/**
 * Parses the tool stdout as JSON.
 *
 * @param result - Tool result wrapper.
 * @returns The parsed body.
 */
function parsed(result: { result: { stdout: Buffer } }): Record<string, unknown> {
  return JSON.parse(result.result.stdout.toString()) as Record<string, unknown>;
}

/**
 * Runs `node -e ""` against a sandbox with `node` allowed.
 *
 * @param sb - Target sandbox.
 * @param extra - Additional run options.
 * @returns The tool result.
 */
async function runNodeCommand(sb: Sandbox, extra: RunSpecOptions = {}) {
  const input: { command: string; args: string[] } = { command: "node", args: ["-e", ""] };
  const options: RunSpecOptions = { allowCommands: ["node"], ...extra };
  return await runSpec(commandTool, input, sb, options);
}

/**
 * Builds a relay denial violation fixture.
 *
 * @param target - Denied target.
 * @returns The fixture.
 */
const relayDenial: (target: string) => ViolationLike = (target: string): ViolationLike => ({
  message: `relay denied ${target}`,
  repeats: 1,
  deniedBy: "permission denied",
  target,
  operation: "network-outbound",
  process: "relay",
  pid: 0,
});

/**
 * Builds a filesystem denial violation fixture.
 *
 * @param target - Denied target.
 * @param operation - Denied operation.
 * @returns The fixture.
 */
const filesystemDenial: (target: string, operation?: string) => ViolationLike = (target: string, operation: string = "file-write-data"): ViolationLike => ({
  message: `node denied ${operation} ${target}`,
  repeats: 1,
  deniedBy: "seatbelt",
  target,
  operation,
  process: "node",
  pid: 123,
});

interface PreparedTarget {
  target: string;
  directory?: string;
}

interface ScenarioChecks {
  external: "none" | "directory";
  sandboxBlocked?: boolean;
  violationCount?: number;
  violation?: { operation: string; target: string };
  request?: { needle: (prepared: PreparedTarget) => string; granted: boolean; exact?: boolean };
  calls: number;
}

interface ViolationScenario {
  name: string;
  prepare: () => Promise<PreparedTarget>;
  violations: (target: string) => ViolationLike[];
  checks: ScenarioChecks;
}

const violationScenarios = [
  { name: "reports a path-like relay target without granting it as a path", prepare: async () : Promise<PreparedTarget> => ({ target: "/home/marius/private.example" }), violations: (target: string) : ViolationLike[] => [relayDenial(target)], checks: { external: "none", sandboxBlocked: true, violation: { operation: "network-outbound", target: "/home/marius/private.example" }, request: { needle: (): string => "private.example", granted: false }, calls: 1 } },
  { name: "auto-approves a structured filesystem violation", prepare: async () : Promise<PreparedTarget> => { const outside: { dir: string; file: string } = await makeOutside(); runtimeRoots().push(outside.dir); const file: string = path.join(outside.dir, "granted.txt"); await fs.writeFile(file, "x"); return { target: file, directory: outside.dir }; }, violations: (target: string) : ViolationLike[] => [filesystemDenial(target)], checks: { external: "directory", request: { needle: (prepared: PreparedTarget): string => `${prepared.directory ?? ""}/*`, granted: true, exact: true }, calls: 2 } },
  { name: "auto-approves the nearest existing ancestor of a structured missing path", prepare: async () : Promise<PreparedTarget> => { const outside: { dir: string; file: string } = await makeOutside(); runtimeRoots().push(outside.dir); return { target: path.join(outside.dir, "missing", "nested", "file.txt"), directory: outside.dir }; }, violations: (target: string) : ViolationLike[] => [filesystemDenial(target)], checks: { external: "directory", calls: 2 } },
  { name: "skips a structured target whose stat fails", prepare: async () : Promise<PreparedTarget> => { const outside: { dir: string; file: string } = await makeOutside(); runtimeRoots().push(outside.dir); const link: string = path.join(outside.dir, "dangling"); await fs.symlink("missing-target", link); return { target: link, directory: outside.dir }; }, violations: (target: string) : ViolationLike[] => [filesystemDenial(target)], checks: { external: "none", request: { needle: (prepared: PreparedTarget): string => prepared.directory ?? "", granted: false }, calls: 1 } },
  { name: "ignores a structured target whose only ancestor is the filesystem root", prepare: async () : Promise<PreparedTarget> => ({ target: `/oc-fs-command-missing-${process.pid}/file.txt` }), violations: (target: string) : ViolationLike[] => [filesystemDenial(target)], checks: { external: "none", request: { needle: (): string => "oc-fs-command-missing", granted: false }, calls: 1 } },
  { name: "does not grant write access for read or exec path violations", prepare: async () : Promise<PreparedTarget> => { const outside: { dir: string; file: string } = await makeOutside(); runtimeRoots().push(outside.dir); return { target: `${outside.dir}/secret.txt`, directory: outside.dir }; }, violations: (target: string) : ViolationLike[] => [filesystemDenial(target, "file-read-data"), filesystemDenial(target, "process-exec"), filesystemDenial(target, "network-outbound"), filesystemDenial(target, "unknown-operation")], checks: { external: "none", violationCount: 4, request: { needle: (prepared: PreparedTarget): string => prepared.directory ?? "", granted: false }, calls: 1 } },
] satisfies readonly ViolationScenario[];

/**
 * Exercises one violation scenario and applies its generic and optional checks.
 *
 * @param scenario - Scenario row.
 * @returns Nothing after the checks pass.
 */
async function runViolationScenario(scenario: ViolationScenario): Promise<void> {
  const prepared: PreparedTarget = await scenario.prepare();
  state().violations = scenario.violations(prepared.target);
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
  const result = await runNodeCommand(sb);
  const body: Record<string, unknown> = parsed(result);
  const paths: string[] = scenario.checks.external === "directory" ? [prepared.directory ?? ""] : [];
  expect(body.externalPaths).toEqual(paths);
  if (scenario.checks.sandboxBlocked !== undefined) expect(body.sandboxBlocked).toBe(scenario.checks.sandboxBlocked);
  if (scenario.checks.violationCount !== undefined) expect(body.violations).toHaveLength(scenario.checks.violationCount);
  if (scenario.checks.violation !== undefined) {
    expect(body.violations).toContainEqual(expect.objectContaining(scenario.checks.violation));
  }
  if (scenario.checks.request !== undefined) {
    const requestCheck = scenario.checks.request;
    const needle: string = requestCheck.needle(prepared);
    const granted: boolean = result.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory" && (requestCheck.exact === true ? request.resources.includes(needle) : request.resources.some((resource: string) : boolean => resource.includes(needle))));
    expect(granted).toBe(requestCheck.granted);
  }
  expect(state().calls).toHaveLength(scenario.checks.calls);
}

interface RejectionScenario {
  name: string;
  arrange: () => void;
  verify?: (calls: Record<string, unknown>[]) => void;
}

const rejectionScenarios: readonly RejectionScenario[] = [
  { name: "surfaces a policy rejection instead of hiding it behind the relay", arrange: () : void => { state().rejectCage = true; } },
  { name: "surfaces a policy rejection on the networking-off fallback too", arrange: () : void => { state().gapOnFirst = true; state().rejectCage = true; }, verify: (calls: Record<string, unknown>[]) : void => { expect(calls).toHaveLength(2); expect(calls[0]).toHaveProperty("relay_control_socket"); expect(calls[1]).not.toHaveProperty("relay_control_socket"); } },
];

/**
 * Applies one rejection scenario and checks the policy error and cage calls.
 *
 * @param scenario - Rejection row.
 * @returns Nothing after the checks pass.
 */
async function runRejectionScenario(scenario: RejectionScenario): Promise<void> {
  scenario.arrange();
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
  await expect(runNodeCommand(sb)).rejects.toMatchObject({
    code: "unsupported",
    message: expect.stringMatching(/exec policy rejected/),
  });
  scenario.verify?.(state().calls);
}

describe("command relay violation discovery", () : void => {
  for (const scenario of violationScenarios) it(scenario.name, (): Promise<void> => runViolationScenario(scenario));

  it("fails as interrupted when the abort arrived before the spawn", async () : Promise<void> => {
    const controller: AbortController = new AbortController();
    state().abortInCage = controller;
    const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-violation-");
    await expect(runNodeCommand(sb, { signal: controller.signal })).rejects.toMatchObject({ code: "interrupted" });

    expect(state()).toMatchObject({ spawns: 0, kill: 0, closed: 0 });
  });

  for (const scenario of rejectionScenarios) it(scenario.name, (): Promise<void> => runRejectionScenario(scenario));

  it.runIf(process.platform === "linux")(
    "runs with networking off when the relay control server cannot start",
    async () : Promise<void> => {
      const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox("fs-command-violation-");
      const blocker: string = path.join(root, "not-a-directory");
      await fs.writeFile(blocker, "x");
      const blockedTmp: string = path.join(blocker, "nested");
      const result = await withRuntime(
        { ...getRuntime(), tmpdir: (): string => blockedTmp },
        async () => await runNodeCommand(sb, { tmpdir: root }),
      );
      const body: Record<string, unknown> = parsed(result);

      expect(body).toMatchObject({
        exitCode: 0,
        network: false,
        networkMode: "disabled",
      });
      expect(body.networkReason).toMatch(/relay control server failed to start/);
      expect(state().calls).toHaveLength(1);
      expect(state().calls[0]).not.toHaveProperty("relay_control_socket");
      expect(state().calls[0]).not.toHaveProperty("relay_run_id");
    },
  );
});
