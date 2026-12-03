import { describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { type Sandbox } from "../../src/core/sandbox.js";
import { killTool } from "../../src/tools/kill.js";
import { pgrepTool } from "../../src/tools/pgrep.js";
import { psTool } from "../../src/tools/ps.js";
import { type AnySpec } from "../cases.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";
import { runtimeCleanups } from "../setup-runtime.js";

/** A live child process available to a process check. */
type Live = ChildProcess | undefined;

/** A handler that validates one completed run. */
type Check = (result: RunSpecResult<never>, live: Live) => Promise<void> | void;

/** Result expectations applied before an optional custom check. */
interface Expectation {
  readonly stdoutContains?: string;
  readonly metadata?: Record<string, unknown>;
}

/** One tool call and the assertions applied to its result. */
interface Step {
  readonly spec: AnySpec;
  /** Tool input, or a factory that resolves it against the live child. */
  readonly input: unknown;
  /** Expected stable error code, or `"*"` for any rejection. */
  readonly code?: string;
  readonly expect?: Expectation;
  readonly check?: Check;
}

/** One named test and its ordered steps. */
interface TestRow {
  readonly name: string;
  readonly live?: boolean;
  readonly steps: readonly Step[];
}

/** One described group of named tests. */
interface Suite {
  readonly title: string;
  readonly cases: readonly TestRow[];
}

/**
 * Starts a long-lived child process that the test can inspect.
 *
 * @returns The running child, registered for teardown.
 */
function sleeper(): ChildProcess {
  const child: ChildProcess = spawn(
    "sleep",
    ["60"],
    { stdio: "ignore" },
  );
  runtimeCleanups().push(async () : Promise<void> => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", () : void => resolve());
    });
  });
  return child;
}

const LIVE_CHECKS: Readonly<Record<"found" | "dry" | "terminated", Check>> = {
  found: (result: RunSpecResult<never>, live: Live) : void => {
    const pids: number[] = result.result.stdout.toString().split("\n").filter(Boolean).map(Number);
    expect(pids).toContain(live?.pid);
  },
  dry: (result: RunSpecResult<never>, live: Live) : void => {
    expect(result.result.stdout.toString()).toContain(`would signal ${String(live?.pid)}`);
    expect(live?.exitCode).toBeNull();
  },
  terminated: async (result: RunSpecResult<never>, live: Live) : Promise<void> => {
    expect(result.result.metadata).toMatchObject({ signal: "TERM", dryRun: false });
    if (live !== undefined && live.exitCode === null && live.signalCode === null) {
      await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
        live.once("exit", () : void => resolve());
      });
    }
    expect(live?.exitCode !== null || live?.signalCode !== null).toBe(true);
  },
};

const HELPERS: Readonly<{
  resolve: (input: unknown, live: Live) => unknown;
  reject: (step: Step, input: unknown, sb: Sandbox) => Promise<void>;
  apply: (step: Step, sb: Sandbox, live: Live) => Promise<void>;
}> = {
  resolve: (input: unknown, live: Live) : unknown => typeof input === "function" ? input(live) : input,
  reject: async (step: Step, input: unknown, sb: Sandbox) : Promise<void> => {
    const pending: Promise<RunSpecResult<never>> = runSpec(step.spec, input, sb);
    if (step.code === "*") {
      await expect(pending).rejects.toBeTruthy();
      return;
    }
    await expect(pending).rejects.toMatchObject({ code: step.code });
  },
  apply: async (step: Step, sb: Sandbox, live: Live) : Promise<void> => {
    const input: unknown = HELPERS.resolve(step.input, live);
    if (step.code !== undefined) {
      await HELPERS.reject(step, input, sb);
      return;
    }
    const result: RunSpecResult<never> = await runSpec(step.spec, input, sb);
    if (step.expect?.stdoutContains !== undefined) expect(result.result.stdout.toString()).toContain(step.expect.stdoutContains);
    if (step.expect?.metadata !== undefined) expect(result.result.metadata).toMatchObject(step.expect.metadata);
    await step.check?.(result, live);
  },
};

const UID: string = String(process.getuid?.() ?? 0);

const SUITES: readonly Suite[] = [
  {
    title: "ps",
    cases: [
      {
        name: "lists the current process as a table and JSON",
        steps: [
          { spec: psTool, input: { pids: [process.pid], noHeader: true }, expect: { stdoutContains: String(process.pid), metadata: { processes: 1 } } },
          {
            spec: psTool,
            input: { pids: [process.pid], format: "json" },
            check: (result: RunSpecResult<never>) : void => {
              const rows: Record<string, unknown>[] = JSON.parse(result.result.stdout.toString()) as Record<string, unknown>[];
              expect(rows[0]).toMatchObject({ pid: process.pid });
              expect(String(rows[0]?.command)).toContain("node");
            },
          },
        ],
      },
      {
        name: "filters by user and command, sorts and limits",
        steps: [
          { spec: psTool, input: { user: UID, limit: 1, noHeader: true }, expect: { metadata: { processes: 1 } } },
          { spec: psTool, input: { command: "node", pids: [process.pid], noHeader: true }, expect: { metadata: { processes: 1 } } },
          { spec: psTool, input: { pids: [process.pid], sortBy: "rss", noHeader: true }, expect: { stdoutContains: String(process.pid) } },
          { spec: psTool, input: { pids: [process.pid], sortBy: "start", noHeader: true }, expect: { stdoutContains: String(process.pid) } },
          { spec: psTool, input: { command: "[" }, code: "invalid" },
        ],
      },
    ],
  },
  {
    title: "pgrep and kill",
    cases: [
      {
        name: "finds processes by command line",
        live: true,
        steps: [
          { spec: pgrepTool, input: { pattern: "sleep 60", full: true }, check: LIVE_CHECKS.found },
          { spec: pgrepTool, input: { pattern: "sleep 60", full: true, count: true }, check: (result: RunSpecResult<never>) : void => { expect(Number(result.result.stdout.toString().trim())).toBeGreaterThanOrEqual(1); } },
          { spec: pgrepTool, input: { pattern: "sleep 60", full: true, newest: true }, expect: { metadata: { matched: 1 } } },
          { spec: pgrepTool, input: { pattern: "sleep 60", full: true, oldest: true }, expect: { metadata: { matched: 1 } } },
          { spec: pgrepTool, input: { pattern: "sleep", full: true, delimiter: " " }, expect: { stdoutContains: " " } },
          { spec: pgrepTool, input: { pattern: "SLEEP 60", full: true, ignoreCase: true }, check: LIVE_CHECKS.found },
          { spec: pgrepTool, input: { pattern: "sleep 60", full: true, user: UID }, check: (result: RunSpecResult<never>) : void => { expect(result.result.metadata.matched).toBeGreaterThanOrEqual(1); } },
          { spec: pgrepTool, input: { pattern: "definitely-not-running-xyz" }, check: (result: RunSpecResult<never>) : void => { expect(result.result.exitCode).toBe(1); } },
          { spec: pgrepTool, input: { pattern: "[" }, code: "invalid" },
          { spec: pgrepTool, input: { pattern: "x", newest: true, oldest: true }, code: "invalid" },
        ],
      },
      {
        name: "supports dry runs and real signals",
        live: true,
        steps: [
          { spec: killTool, input: (live: Live) => ({ pids: [live?.pid as number], dryRun: true }), check: LIVE_CHECKS.dry },
          { spec: killTool, input: (live: Live) => ({ pids: [live?.pid as number], signal: "TERM" }), check: LIVE_CHECKS.terminated },
          { spec: killTool, input: { pids: [999_999] }, code: "not-found" },
          { spec: killTool, input: { pids: [1] }, code: "*" },
        ],
      },
    ],
  },
];

SUITES.forEach((suite: Suite) : void => {
  describe(suite.title, () : void => {
    suite.cases.forEach((test: TestRow) : void => {
      it(test.name, async () : Promise<void> => {
        const { sb }: { root: string; sb: Sandbox } = await makeSandbox("fs-batch1-process-");
        const live: Live = test.live === true ? sleeper() : undefined;
        for (const step of test.steps) await HELPERS.apply(step, sb, live);
      });
    });
  });
});
