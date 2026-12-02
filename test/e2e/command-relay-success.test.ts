import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as path from "node:path";
import { once } from "node:events";
import { Sandbox } from "../../src/core/sandbox.js";
import { RELAY_HELLO, encodeDecisionRequest, encodeFrame } from "../../src/core/relay-protocol.js";
import { commandTool } from "../../src/tools/command.js";
import { makeRoot, runSpec } from "../helpers.js";

interface MockState {
  options?: Record<string, unknown>;
  policy?: {
    fs: { access: string; target: { subpath: string } }[];
    net?: string;
  };
  spawnEnv?: Record<string, string>;
  decision?: { verdict: number; reason: string };
  repeatDecision?: { verdict: number; reason: string };
  closed: number;
}

const state: MockState = vi.hoisted<MockState>(() : { closed: number; } => ({ closed: 0 }));

vi.mock("procage", async () : Promise<{ Policy: typeof Policy; Cage: typeof Cage; CapabilityGapError: typeof CapabilityGapError; }> => {
  /** Mock capability error. */
  class CapabilityGapError extends Error {}

  const Policy: {
    preset: () => { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } };
    fromJSON: (doc: unknown) => Record<string, never>;
  } = {
    preset: (): { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } } => ({
      toJSON: (): { fs: never[]; net: string; ipc: { unix_sockets: never[] } } => ({
        fs: [],
        net: "none",
        ipc: { unix_sockets: [] },
      }),
    }),
    fromJSON: (doc: unknown): Record<string, never> => {
      state.policy = doc as MockState["policy"];
      return {};
    },
  };

  /** Mock cage that drives a real relay control handshake. */
  class Cage {
    /**
     * Stores the cage options for the test.
     *
     * @param {unknown} _policy
     * @param {Record<string, unknown>} options
     */
    constructor(_policy: unknown, options: Record<string, unknown>) {
      state.options = options;
    }

    /**
     * Performs the relay handshake and returns a canned child result.
     *
     * @param {string[]} _command
     * @param {{ env?: Record<string, string> }} options
     * @returns {Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<never[]>; kill: () => void; close: () => void; }>}
     */
    async spawn(_command: string[], options: { env?: Record<string, string> }): Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<never[]>; kill: () => void; close: () => void; }> {
      state.spawnEnv = options.env;
      const socketPath: unknown = state.options?.relay_control_socket;
      const runId: bigint = BigInt(state.options?.relay_run_id as string);
      if (typeof socketPath !== "string") throw new TypeError("relay control socket missing");
      const socket: net.Socket = net.createConnection(socketPath);
      await once(socket, "connect");
      const frames: Buffer[] = [];
      const waiters: ((frame: Buffer) => void)[] = [];
      let buffer: Buffer<ArrayBuffer> = Buffer.alloc(0);
      socket.on("data", (chunk: NonSharedBuffer) : void => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 4) {
          const length: number = buffer.readUInt32BE(0);
          if (buffer.length < length + 4) break;
          const frame: Buffer<ArrayBuffer> = buffer.subarray(4, length + 4);
          buffer = buffer.subarray(length + 4);
          const waiter: ((frame: Buffer) => void) | undefined = waiters.shift();
          if (waiter === undefined) frames.push(frame);
          else waiter(frame);
        }
      });
      /**
       * Reads the next control frame.
       *
       * @returns {Promise<Buffer>}
       */
      const next: () => Promise<Buffer> = async (): Promise<Buffer> => {
        const frame: Buffer<ArrayBufferLike> | undefined = frames.shift();
        if (frame !== undefined) return frame;
        return await new Promise<Buffer>((resolve: (value: Buffer<ArrayBufferLike> | PromiseLike<Buffer<ArrayBufferLike>>) => void) : number => waiters.push(resolve));
      };

      const hello: Buffer<ArrayBuffer> = Buffer.alloc(14);
      hello.writeUInt8(RELAY_HELLO, 0);
      hello.writeUInt8(1, 1);
      hello.writeBigUInt64BE(runId, 2);
      hello.writeUInt32BE(4242, 10);
      socket.write(encodeFrame(hello));
      await next();

      socket.write(encodeDecisionRequest({
        id: 1n,
        resource: "registry.npmjs.org",
        port: 443,
        proto: 1,
      }));
      const response: Buffer<ArrayBufferLike> = await next();
      const reasonLength: number = response.readUInt16BE(10);
      state.decision = {
        verdict: response.readUInt8(9),
        reason: response.subarray(12, 12 + reasonLength).toString("utf8"),
      };
      // A second flow for the same resource must not duplicate the grant.
      socket.write(encodeDecisionRequest({
        id: 2n,
        resource: "registry.npmjs.org",
        port: 443,
        proto: 1,
      }));
      const repeated: Buffer<ArrayBufferLike> = await next();
      const repeatedReason: number = repeated.readUInt16BE(10);
      state.repeatDecision = {
        verdict: repeated.readUInt8(9),
        reason: repeated.subarray(12, 12 + repeatedReason).toString("utf8"),
      };
      socket.end();

      return {
        output: async () : Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: false; }> => ({
          stdout: Buffer.from(state.decision?.verdict === 1 ? "allowed" : "denied"),
          stderr: Buffer.alloc(0),
          exitCode: state.decision?.verdict === 1 ? 0 : 1,
          signal: null,
          timedOut: false,
        }),
        violations: async () : Promise<never[]> => [],
        kill: () : void => {
          return;
        },
        close: () : void => {
          state.closed++;
        },
      };
    }
  }

  return {
    Policy,
    Cage,
    CapabilityGapError,
  };
});

const roots: string[] = [];

beforeEach(() : void => {
  state.options = undefined;
  state.policy = undefined;
  state.spawnEnv = undefined;
  state.decision = undefined;
  state.repeatDecision = undefined;
  state.closed = 0;
});

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Runs the command tool against a fresh sandbox.
 *
 * @param {boolean} [denyNetwork]
 * @param {boolean} [denyLegacyNetwork]
 * @param {boolean} [grantNode]
 * @returns {Promise<{ result: Awaited<ReturnType<typeof runSpec>>; body: Record<string, unknown> }>}
 */
async function run(
  denyNetwork: boolean = false,
  denyLegacyNetwork: boolean = false,
  grantNode: boolean = true,
): Promise<{ result: Awaited<ReturnType<typeof runSpec>>; body: Record<string, unknown> }> {
  const root: string = await makeRoot("fs-command-relay-success-");
  roots.push(root);
  const sb: Sandbox = await Sandbox.create(root);
  const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
    commandTool,
    { command: "node", args: ["-e", "process.stdout.write('unused')"] },
    sb,
    {
      allowCommands: ["node"],
      denyNetwork,
      denyLegacyNetwork,
      grantNode,
    },
  );
  return { result, body: JSON.parse(result.result.stdout.toString()) as Record<string, unknown> };
}

describe("command relay success", () : void => {
  it("passes the relay endpoint and authorizes the named flow", async () : Promise<void> => {
    const { result, body }: { result: Awaited<ReturnType<typeof runSpec>>; body: Record<string, unknown>; } = await run();
    const socketPath: unknown = state.options?.relay_control_socket;

    expect(state.options).toMatchObject({
      relay_control_socket: expect.any(String),
      relay_run_id: expect.stringMatching(/^\d+$/),
    });
    expect(state.decision).toEqual({ verdict: 1, reason: "allowed" });
    expect(state.repeatDecision).toEqual({ verdict: 1, reason: "allowed" });
    expect(body).toMatchObject({
      stdout: "allowed",
      exitCode: 0,
      network: true,
      networkMode: "relay",
      networkHosts: ["registry.npmjs.org"],
    });
    expect(body).not.toHaveProperty("networkReason");
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "fs_command_network" && request.resources.includes("registry.npmjs.org"),
      ),
    ).toBe(true);
    expect(state.closed).toBe(1);
    await expect(fs.access(socketPath as string)).rejects.toThrow();
  });

  it("passes only TMPDIR and proxy settings to the child", async () : Promise<void> => {
    const original: { HTTPS_PROXY: string | undefined; npm_config_https_proxy: string | undefined; FS_EXEC_TEST_CANARY: string | undefined; } = {
      HTTPS_PROXY: process.env.HTTPS_PROXY,
      npm_config_https_proxy: process.env.npm_config_https_proxy,
      FS_EXEC_TEST_CANARY: process.env.FS_EXEC_TEST_CANARY,
    };
    process.env.HTTPS_PROXY = "http://proxy.example:8443";
    process.env.npm_config_https_proxy = "http://proxy.example:8443";
    process.env.FS_EXEC_TEST_CANARY = "must-not-reach-the-child";
    try {
      await run(
        false,
        false,
        false,
      );
      expect(state.spawnEnv).toMatchObject({
        TMPDIR: expect.any(String),
        HTTPS_PROXY: "http://proxy.example:8443",
        npm_config_https_proxy: "http://proxy.example:8443",
      });
      expect(state.spawnEnv).not.toHaveProperty("FS_EXEC_TEST_CANARY");
      expect(state.spawnEnv).not.toHaveProperty("HOME");
      expect(state.spawnEnv).not.toHaveProperty("PATH");
    } finally {
      const sourceName: Iterable<[string, string | undefined]> = Object.entries(original);
      for (const [name, value] of sourceName) {
        if (value === undefined) Reflect.deleteProperty(process.env, name);
        else process.env[name] = value;
      }
    }
  });

  it("grants read and exec only for configured command paths", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-command-relay-paths-");
    roots.push(dir);
    const real: string = await fs.realpath(dir);
    const root: string = await makeRoot("fs-command-relay-root-");
    roots.push(root);
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", "process.stdout.write('unused')"] },
      await Sandbox.create(root),
      { allowCommands: ["node"], commandPaths: [real] },
    );
    const rules: { access: string; target: { subpath: string; }; }[] = state.policy?.fs ?? [];
    expect(rules).toContainEqual({ access: "read", target: { subpath: real } });
    expect(rules).toContainEqual({ access: "exec", target: { subpath: real } });
    expect(rules.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === "write" && rule.target.subpath === real)).toBe(false);
    const childPath: string = [...result.commandPaths, process.env.PATH ?? ""]
      .filter((entry: string) : boolean => entry.length > 0)
      .join(path.delimiter);
    expect(state.spawnEnv?.PATH).toBe(childPath);
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject({ exitCode: 0 });
  });

  it("executes a symlink target without granting its directory read or write", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-command-link-path-");
    const targetDir: string = await makeRoot("fs-command-link-target-");
    roots.push(dir, targetDir);
    const realDir: string = await fs.realpath(dir);
    const realTargetDir: string = await fs.realpath(targetDir);
    const target: string = path.join(realTargetDir, "true-binary");
    await fs.copyFile("/usr/bin/true", target);
    await fs.chmod(target, 0o755);
    await fs.symlink(target, path.join(realDir, "fs-command-link"));
    const root: string = await makeRoot("fs-command-link-root-");
    roots.push(root);
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "fs-command-link" },
      await Sandbox.create(root),
      { allowCommands: ["fs-command-link"], commandPaths: [realDir] },
    );
    const rules: { access: string; target: { subpath: string; }; }[] = state.policy?.fs ?? [];
    expect(rules).toContainEqual({ access: "read", target: { subpath: realDir } });
    expect(rules).toContainEqual({ access: "exec", target: { subpath: realDir } });
    // The resolved target's directory gets the existing exec rule needed to run
    // it, but the option must not add read or write there.
    expect(rules).toContainEqual({ access: "exec", target: { subpath: realTargetDir } });
    expect(rules.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === "read" && rule.target.subpath === realTargetDir)).toBe(false);
    expect(rules.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === "write" && rule.target.subpath === realTargetDir)).toBe(false);
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject({ exitCode: 0 });
  });

  it("does not consult a legacy fs_exec_network rule", async () : Promise<void> => {
    // A policy that denies only the removed action must not block the flow:
    // the relay asks fs_command_network, never the old name.
    const { result, body }: { result: Awaited<ReturnType<typeof runSpec>>; body: Record<string, unknown>; } = await run(false, true);
    expect(state.decision).toEqual({ verdict: 1, reason: "allowed" });
    expect(body).toMatchObject({
      stdout: "allowed",
      exitCode: 0,
      network: true,
      networkHosts: ["registry.npmjs.org"],
    });
    expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_exec_network")).toBe(false);
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "fs_command_network" && request.resources.includes("registry.npmjs.org"),
      ),
    ).toBe(true);
  });

  it("denies the flow when fs_command_network rejects the resource", async () : Promise<void> => {
    const { result, body }: { result: Awaited<ReturnType<typeof runSpec>>; body: Record<string, unknown>; } = await run(true);
    expect(state.decision).toEqual({ verdict: 0, reason: "permission denied by test" });
    expect(body).toMatchObject({
      stdout: "denied",
      exitCode: 1,
      networkHosts: [],
    });
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "fs_command_network" && request.resources.includes("registry.npmjs.org"),
      ),
    ).toBe(true);
  });
});
