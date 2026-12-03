import { aroundEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as path from "node:path";
import { once } from "node:events";
import { RELAY_HELLO, encodeFrame } from "../../src/core/relay-protocol.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { commandTool } from "../../src/tools/command.js";
import { makeRoot, makeSandbox, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { runtimeEnv, runtimeRoots } from "../setup-runtime.js";

/** The verdict the relay gave one flow. */
interface Decision {
  readonly verdict: number;
  readonly reason: string;
}

/** One filesystem rule of the policy document. */
interface PolicyRule {
  readonly access: string;
  readonly target: { readonly subpath: string };
}

/** The policy document the mocked preset hands out. */
interface MockPolicy {
  fs: PolicyRule[];
  net: string;
  ipc: { unix_sockets: string[] };
}

/** Relay state the procage mock records for the running test. */
interface MockState {
  options?: Record<string, unknown>;
  policy: { fs: PolicyRule[]; net?: string } | undefined;
  spawnEnv: Record<string, string> | undefined;
  decision?: Decision;
  repeatDecision?: Decision;
  closed: number;
}

/** The per-test runtime carrying the relay state. */
interface RelayRuntime extends Runtime {
  relayState: MockState;
}

/** One mock child handle, as the command tool consumes it. */
interface ChildHandle {
  output: () => Promise<{ stdout: Buffer; stderr: Buffer; exitCode: number; signal: null; timedOut: boolean }>;
  violations: () => Promise<never[]>;
  kill: () => void;
  close: () => void;
}

/** The procage surface the command tool uses. */
interface ProcageMock {
  Policy: {
    preset: () => { toJSON: () => MockPolicy };
    fromJSON: (document: unknown) => Record<string, never>;
  };
  Cage: new (policy: unknown, options: Record<string, unknown>) => {
    spawn: (command: readonly string[], spawnOptions: { env?: Record<string, string> }) => Promise<ChildHandle>;
  };
  CapabilityGapError: typeof Error;
}

/** A reader that hands out complete control frames in arrival order. */
interface FrameReader {
  /** Waits for the next frame. */
  take: () => Promise<Buffer>;
}

/** A test body, as vitest hands it to `aroundEach`. */
type TestBody = () => Promise<void>;

vi.mock("procage", async (): Promise<ProcageMock> => {
  const runtimeModule: { getRuntime: () => Runtime } = await import("../../src/core/runtime.js");

  /**
   * Returns the relay state of the running test.
   *
   * @returns The per-test relay state.
   */
  function relay(): MockState {
    const runtime: Runtime = runtimeModule.getRuntime();
    return (runtime as RelayRuntime).relayState;
  }

  /** Capability error the real package reports for unsupported backends. */
  class CapabilityGapError extends Error {}

  /**
   * Builds an empty policy document the command tool may mutate.
   *
   * @returns A fresh preset document.
   */
  const emptyPolicy = (): MockPolicy => ({ fs: [], net: "none", ipc: { unix_sockets: [] } });

  /** Policy stub that records the document the command tool builds. */
  const Policy: ProcageMock["Policy"] = {
    preset: () => ({ toJSON: emptyPolicy }),
    fromJSON: (document: unknown): Record<string, never> => {
      relay().policy = document as MockState["policy"];
      return {};
    },
  };

  /**
   * Builds the client HELLO payload for one relay run.
   *
   * @param runId - Unsigned run id handed to the cage.
   * @returns The hello payload bytes.
   */
  function helloFrame(runId: bigint): Buffer {
    const id: Buffer = Buffer.alloc(8);
    id.writeBigUInt64BE(runId);
    const port: Buffer = Buffer.alloc(4);
    port.writeUInt32BE(4242);
    return Buffer.concat([Buffer.from([RELAY_HELLO, 1]), id, port]);
  }

  /**
   * Returns the total byte length of a complete length-prefixed frame.
   *
   * @param buffered - Bytes received so far.
   * @returns The frame length, or 0 while the frame is incomplete.
   */
  function frameLength(buffered: Buffer): number {
    if (buffered.length < 4) return 0;
    const payload: number = buffered.readUInt32BE(0);
    return buffered.length > payload + 3 ? payload + 4 : 0;
  }

  /**
   * Buffers socket chunks and dispatches whole control frames.
   *
   * @param socket - Connected control socket.
   * @returns A reader resolving in frame order.
   */
  function readFrames(socket: net.Socket): FrameReader {
    const received: Buffer[] = [];
    const pending: ((frame: Buffer) => void)[] = [];
    let buffered: Buffer = Buffer.alloc(0);
    socket.on("data", (chunk: Buffer): void => {
      buffered = Buffer.concat([buffered, chunk]);
      for (let size: number = frameLength(buffered); size > 0; size = frameLength(buffered)) {
        const frame: Buffer = buffered.subarray(4, size);
        buffered = buffered.subarray(size);
        const waiter: ((frame: Buffer) => void) | undefined = pending.shift();
        if (waiter === undefined) received.push(frame);
        else waiter(frame);
      }
    });
    return {
      take: async (): Promise<Buffer> => {
        const ready: Buffer | undefined = received.shift();
        if (ready !== undefined) return ready;
        const deferred: PromiseWithResolvers<Buffer> = Promise.withResolvers<Buffer>();
        pending.push(deferred.resolve);
        return await deferred.promise;
      },
    };
  }

  /**
   * Asks the relay to decide one flow and parses the answer.
   *
   * @param frames - Reader for the control socket.
   * @param socket - Control socket to write the request to.
   * @param id - Flow id, unique per request.
   * @returns The verdict and reason the relay sent back.
   */
  async function decide(frames: FrameReader, socket: net.Socket, id: bigint): Promise<Decision> {
    socket.write(encodeDecisionRequest({ id, resource: "registry.npmjs.org", port: 443, proto: 1 }));
    const response: Buffer = await frames.take();
    const length: number = response.readUInt16BE(10);
    return { verdict: response.readUInt8(9), reason: response.subarray(12, 12 + length).toString("utf8") };
  }

  /**
   * Builds the canned child handle for one relay verdict.
   *
   * @param state - Relay state recorded for the test.
   * @returns A handle whose output follows the decision.
   */
  const childHandle = (state: MockState): ChildHandle => {
    const allowed: boolean = state.decision?.verdict === 1;
    return {
      output: async (): Promise<{ stdout: Buffer; stderr: Buffer; exitCode: number; signal: null; timedOut: boolean }> => ({ stdout: Buffer.from(allowed ? "allowed" : "denied"), stderr: Buffer.alloc(0), exitCode: allowed ? 0 : 1, signal: null, timedOut: false }),
      violations: async (): Promise<never[]> => [],
      kill: (): void => undefined,
      close: (): void => {
        state.closed++;
      },
    };
  };

  /** Cage stub that drives a real relay control handshake. */
  class Cage {
    /**
     * Stores the cage options for the test.
     *
     * @param _policy - Policy document handed to the real constructor.
     * @param options - Cage options including the relay endpoint.
     */
    constructor(_policy: unknown, options: Record<string, unknown>) {
      relay().options = options;
    }

    /**
     * Performs the relay handshake and returns a canned child result.
     *
     * @param _command - Child command line.
     * @param spawnOptions - Spawn options carrying the child environment.
     * @returns A canned child handle.
     */
    async spawn(_command: readonly string[], spawnOptions: { env?: Record<string, string> }): Promise<ChildHandle> {
      const state: MockState = relay();
      state.spawnEnv = spawnOptions.env;
      const socketPath: unknown = state.options?.relay_control_socket;
      if (typeof socketPath !== "string") throw new TypeError("relay control socket missing");
      const socket: net.Socket = net.createConnection(socketPath);
      const frames: FrameReader = readFrames(socket);
      await once(socket, "connect");
      socket.write(encodeFrame(helloFrame(BigInt(state.options?.relay_run_id as string))));
      await frames.take();
      state.decision = await decide(frames, socket, 1n);
      // A second flow for the same resource must not duplicate the grant.
      state.repeatDecision = await decide(frames, socket, 2n);
      socket.end();
      return childHandle(state);
    }
  }

  const procageApi: ProcageMock = { Policy, Cage, CapabilityGapError: CapabilityGapError as unknown as ErrorConstructor };
  return procageApi;
});

/**
 * Returns the relay state of the running test.
 *
 * @param runtime - Per-test runtime to read from.
 * @returns The per-test relay state.
 */
function relayState(runtime: RelayRuntime = getRuntime() as RelayRuntime): MockState {
  return runtime.relayState;
}

aroundEach(async (runTest: TestBody): Promise<void> => {
  const runtime: RelayRuntime = { ...getRuntime(), relayState: { policy: undefined, spawnEnv: undefined, closed: 0 } };
  await withRuntime(runtime, runTest);
});

/** Input of the command tool used by every case. */
interface CommandInput {
  readonly command: string;
  readonly args?: readonly string[];
}

/** Default child of the relay cases; it never actually runs. */
const NODE_INPUT: CommandInput = { command: "node", args: ["-e", "process.stdout.write('unused')"] };

/** A finished command run with its parsed JSON body. */
interface Outcome {
  readonly result: RunSpecResult<CommandInput>;
  readonly body: Record<string, unknown>;
}

/** Run options and paths contributed by an async fixture. */
interface Fixture {
  readonly options?: RunSpecOptions;
  readonly paths: readonly string[];
}

/** One row of the relay success table. */
interface RelayCase {
  readonly name: string;
  readonly options?: RunSpecOptions;
  readonly input?: CommandInput;
  readonly env?: Readonly<Record<string, string>>;
  readonly fixture?: () => Promise<Fixture>;
  readonly verify: Verify;
}

/** Assertions over a finished run and its fixture. */
type Verify = (outcome: Outcome, fixture: Fixture) => Promise<void>;

/**
 * Runs the command tool against a fresh sandbox and parses its body.
 *
 * @param options - Run options merged over the relay defaults.
 * @param input - Command tool input.
 * @returns The tool result and its parsed body.
 */
async function launch(options: RunSpecOptions, input: CommandInput = NODE_INPUT): Promise<Outcome> {
  const sandbox = await makeSandbox("fs-command-relay-");
  const result: RunSpecResult<CommandInput> = await runSpec(commandTool, input, sandbox.sb, { allowCommands: [input.command], ...options });
  return { result, body: JSON.parse(result.result.stdout.toString()) as Record<string, unknown> };
}

/**
 * Groups the recorded permission requests by action.
 *
 * @param result - Finished command run.
 * @returns Granted resources per action, in request order.
 */
function grantsByAction(result: RunSpecResult<CommandInput>): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const request of result.requests) {
    const granted: string[] = grouped.get(request.action) ?? [];
    grouped.set(request.action, [...granted, ...request.resources]);
  }
  return grouped;
}

/**
 * Returns the recorded policy rules that name one subpath.
 *
 * @param subpath - Canonical target path.
 * @returns Matching rules.
 */
function rulesFor(subpath: string): PolicyRule[] {
  return (relayState().policy?.fs ?? []).filter((rule: PolicyRule): boolean => rule.target.subpath === subpath);
}

/**
 * Copies the system `true` binary into a directory.
 *
 * @param directory - Target directory.
 * @returns The copied binary path.
 */
async function copyTrueBinary(directory: string): Promise<string> {
  const target: string = path.join(directory, "true-binary");
  await fs.copyFile("/usr/bin/true", target);
  await fs.chmod(target, 0o755);
  return target;
}

/**
 * Applies environment overrides and returns a restore callback.
 *
 * @param values - Variables to set for the case.
 * @returns Restores the previous values, including absence.
 */
function overrideEnv(values: Readonly<Record<string, string>>): () => void {
  const previous: Record<string, string | undefined> = Object.fromEntries(Object.keys(values).map((key: string): [string, string | undefined] => [key, runtimeEnv()[key]]));
  Object.assign(runtimeEnv(), values);
  return (): void => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Reflect.deleteProperty(runtimeEnv(), key);
      else runtimeEnv()[key] = value;
    }
  };
}

/**
 * Runs one table row: environment, fixture, launch and verification.
 *
 * @param entry - Row to run.
 * @returns Resolves once the row's assertions pass.
 */
async function runCase(entry: RelayCase): Promise<void> {
  const restore: () => void = entry.env === undefined ? (): void => undefined : overrideEnv(entry.env);
  try {
    const fixture: Fixture = entry.fixture === undefined ? { paths: [] } : await entry.fixture();
    const outcome: Outcome = await launch({ ...entry.options, ...fixture.options }, entry.input);
    await entry.verify(outcome, fixture);
  } finally {
    restore();
  }
}

/**
 * Builds a relay case row from its non-default fields.
 *
 * @param name - Test name.
 * @param parts - Row fields besides the name.
 * @returns The table row.
 */
function relayCase(name: string, parts: Omit<RelayCase, "name">): RelayCase {
  return { name, ...parts };
}

/**
 * Builds a case whose relay rejects `fs_command_network`.
 *
 * @param name - Test name.
 * @param verify - Assertions for the denied run.
 * @returns The table row.
 */
function deniedCase(name: string, verify: Verify): RelayCase {
  return { name, options: { denyNetwork: true }, verify };
}

/** The verdict of an allowed flow. */
const ALLOWED: Decision = { verdict: 1, reason: "allowed" };

/** Proxy variables and a canary the child must not inherit. */
const PROXY_ENV: Record<string, string> = { HTTPS_PROXY: "http://proxy.example:8443", npm_config_https_proxy: "http://proxy.example:8443", FS_EXEC_TEST_CANARY: "must-not-reach-the-child" };

const CASES: readonly RelayCase[] = [
  relayCase("passes the relay endpoint and authorizes the named flow", {
    verify: async (outcome: Outcome): Promise<void> => {
      const socketPath: unknown = relayState().options?.relay_control_socket;
      expect(relayState().options).toMatchObject({ relay_control_socket: expect.any(String), relay_run_id: expect.stringMatching(/^\d+$/) });
      expect([relayState().decision, relayState().repeatDecision]).toEqual([ALLOWED, ALLOWED]);
      expect(outcome.body).toMatchObject({ stdout: "allowed", exitCode: 0, network: true, networkMode: "relay", networkHosts: ["registry.npmjs.org"] });
      expect(outcome.body).not.toHaveProperty("networkReason");
      expect(grantsByAction(outcome.result).get("fs_command_network") ?? []).toContain("registry.npmjs.org");
      expect(relayState().closed).toBe(1);
      await expect(fs.access(socketPath as string)).rejects.toThrow();
    },
  }),
  relayCase("passes only TMPDIR and proxy settings to the child", {
    options: { grantNode: false },
    env: PROXY_ENV,
    verify: async (): Promise<void> => {
      expect(relayState().spawnEnv).toMatchObject({ TMPDIR: expect.any(String), HTTPS_PROXY: "http://proxy.example:8443", npm_config_https_proxy: "http://proxy.example:8443" });
      expect(Object.keys(relayState().spawnEnv ?? {})).not.toEqual(expect.arrayContaining(["FS_EXEC_TEST_CANARY", "HOME", "PATH"]));
    },
  }),
  relayCase("grants read and exec only for configured command paths", {
    fixture: async (): Promise<Fixture> => {
      const launched: string = await makeRoot("fs-command-relay-paths-");
      runtimeRoots().push(launched);
      const real: string = await fs.realpath(launched);
      return { options: { commandPaths: [real] }, paths: [real] };
    },
    verify: async (outcome: Outcome, fixture: Fixture): Promise<void> => {
      const real: string = fixture.paths[0] ?? "";
      expect(new Set(rulesFor(real).map((rule: PolicyRule): string => rule.access))).toEqual(new Set(["read", "exec"]));
      expect(outcome.body).toMatchObject({ exitCode: 0 });
      const childPath: string = [...outcome.result.commandPaths, runtimeEnv().PATH ?? ""].filter((entry: string): boolean => entry.length > 0).join(path.delimiter);
      expect(relayState().spawnEnv?.PATH).toBe(childPath);
    },
  }),
  relayCase("executes a symlink target without granting its directory read or write", {
    input: { command: "fs-command-link" },
    fixture: async (): Promise<Fixture> => {
      const roots: string[] = [await makeRoot("fs-command-link-path-"), await makeRoot("fs-command-link-target-")];
      runtimeRoots().push(...roots);
      const [realDir = "", realTargetDir = ""] = await Promise.all(roots.map((dir: string): Promise<string> => fs.realpath(dir)));
      await fs.symlink(path.relative(realDir, await copyTrueBinary(realTargetDir)), path.join(realDir, "fs-command-link"));
      return { options: { commandPaths: [realDir] }, paths: [realDir, realTargetDir] };
    },
    verify: async (outcome: Outcome, fixture: Fixture): Promise<void> => {
      const [realDir = "", realTargetDir = ""] = fixture.paths;
      expect(new Set(rulesFor(realDir).map((rule: PolicyRule): string => rule.access))).toEqual(new Set(["read", "exec"]));
      // The resolved target's directory gets the existing exec rule needed to
      // run it, but the option must not add read or write there.
      expect(new Set(rulesFor(realTargetDir).map((rule: PolicyRule): string => rule.access))).toEqual(new Set(["exec"]));
      expect(outcome.body).toMatchObject({ exitCode: 0 });
    },
  }),
  relayCase("does not consult a legacy fs_exec_network rule", {
    options: { denyLegacyNetwork: true },
    verify: async (outcome: Outcome): Promise<void> => {
      // A policy that denies only the removed action must not block the flow:
      // the relay asks fs_command_network, never the old name.
      expect(relayState().decision).toEqual(ALLOWED);
      expect(outcome.body).toMatchObject({ stdout: "allowed", exitCode: 0, network: true, networkHosts: ["registry.npmjs.org"] });
      expect(grantsByAction(outcome.result).has("fs_exec_network")).toBe(false);
      expect(grantsByAction(outcome.result).get("fs_command_network") ?? []).toContain("registry.npmjs.org");
    },
  }),
  deniedCase("denies the flow when fs_command_network rejects the resource", async (outcome: Outcome): Promise<void> => {
    expect(relayState().decision).toEqual({ verdict: 0, reason: "permission denied by test" });
    expect(outcome.body).toMatchObject({ stdout: "denied", exitCode: 1, networkHosts: [] });
    expect(grantsByAction(outcome.result).get("fs_command_network") ?? []).toContain("registry.npmjs.org");
  }),
];

describe("command relay success", (): void => {
  /**
   * Registers one table row as a test.
   *
   * @param entry - Row to register.
   */
  const register = (entry: RelayCase): void => {
    it(entry.name, (): Promise<void> => runCase(entry));
  };
  CASES.forEach(register);
});
