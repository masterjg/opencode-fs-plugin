import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as NodeFs from "node:fs";
import * as fs from "node:fs/promises";
import { Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { makeRoot, runSpec } from "../helpers.js";

interface CageCall {
  relay?: unknown;
  relay_run_id?: unknown;
  relay_control_socket?: unknown;
  [key: string]: unknown;
}

interface MockState {
  calls: CageCall[];
  socketExisted: boolean[];
  docs: { net?: unknown; ipc?: { unix_sockets?: unknown[] } }[];
  spawns: number;
  closed: number;
}

const state: MockState = vi.hoisted<MockState>(() : { calls: never[]; socketExisted: never[]; docs: never[]; spawns: number; closed: number; } => ({
  calls: [],
  socketExisted: [],
  docs: [],
  spawns: 0,
  closed: 0,
}));

vi.mock("procage", async () : Promise<{ Policy: typeof Policy; Cage: typeof Cage; CapabilityGapError: typeof CapabilityGapError; }> => {
  const { existsSync: socketExists }: typeof NodeFs = await import("node:fs");

  /** Mock capability error carrying the reported gaps. */
  class CapabilityGapError extends Error {
    readonly gaps: { construct: string; kind: string }[];

    /**
     * Stores the message and gaps.
     *
     * @param {string} message
     * @param {{ construct: string; kind: string }[]} gaps
     */
    constructor(message: string, gaps: { construct: string; kind: string }[]) {
      super(message);
      this.name = "CapabilityGapError";
      this.gaps = gaps;
    }
  }

  const Policy: {
    preset: () => { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } };
    fromJSON: (doc: { net?: unknown; ipc?: { unix_sockets?: unknown[] } }) => Record<string, never>;
  } = {
    preset: (): { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } } => ({
      toJSON: (): { fs: never[]; net: string; ipc: { unix_sockets: never[] } } => ({
        fs: [],
        net: "none",
        ipc: { unix_sockets: [] },
      }),
    }),
    fromJSON: (doc: { net?: unknown; ipc?: { unix_sockets?: unknown[] } }): Record<string, never> => {
      state.docs.push(doc);
      return {};
    },
  };

  /** Mock cage that fails its first construction with a capability gap. */
  class Cage {
    /**
     * Records the call and throws a capability gap on the first attempt.
     *
     * @param {unknown} _policy
     * @param {CageCall} [options]
     */
    constructor(_policy: unknown, options: CageCall = {}) {
      state.calls.push(options);
      state.socketExisted.push(
        typeof options.relay_control_socket === "string" && socketExists(options.relay_control_socket),
      );
      if (state.calls.length === 1) {
        throw new CapabilityGapError("capability gaps: net-relay on linux tier t2: no network namespace", [
          { construct: "net-relay", kind: "unsupported" },
        ]);
      }
    }

    /**
     * Returns a canned fallback child result.
     *
     * @returns {Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<never[]>; kill: () => void; close: () => void; }>}
     */
    async spawn(): Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<never[]>; kill: () => void; close: () => void; }> {
      state.spawns++;
      return {
        output: async () : Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: false; }> => ({
          stdout: Buffer.from("fallback"),
          stderr: Buffer.alloc(0),
          exitCode: 0,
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
  state.calls.length = 0;
  state.socketExisted.length = 0;
  state.docs.length = 0;
  state.spawns = 0;
  state.closed = 0;
});

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

describe("command relay fallback", () : void => {
  it("starts the relay first, then retries with networking disabled on an unsupported backend", async () : Promise<void> => {
    const root: string = await makeRoot("fs-command-relay-fallback-");
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", "process.stdout.write('ignored')"] },
      sb,
      { allowCommands: ["node"] },
    );
    const body: Record<string, unknown> = JSON.parse(result.result.stdout.toString()) as Record<string, unknown>;

    expect(body).toMatchObject({
      stdout: "fallback",
      exitCode: 0,
      networkMode: "disabled",
      network: false,
    });
    expect(body.networkReason).toMatch(/net-relay/);

    expect(state.calls).toHaveLength(2);
    const first: CageCall | undefined = state.calls[0];
    if (first === undefined) throw new Error("missing first cage call");
    expect(first.relay_control_socket).toEqual(expect.any(String));
    expect(first.relay_run_id).toEqual(expect.stringMatching(/^\d+$/));
    expect(state.socketExisted[0]).toBe(true);
    const runId: bigint = BigInt(first.relay_run_id as string);
    expect(runId).toBeGreaterThanOrEqual(0n);
    expect(runId).toBeLessThanOrEqual(0xffff_ffff_ffff_ffffn);
    expect(state.calls[1]).not.toHaveProperty("relay_control_socket");
    expect(state.calls[1]).not.toHaveProperty("relay_run_id");

    // Both attempts lower a policy with networking off: the relay attempt is
    // replaced by procage, and the fallback keeps Network::None. Neither
    // grants resolver sockets or a macOS resolver exception.
    expect(state.docs).toHaveLength(2);
    for (const doc of state.docs) {
      expect(doc.net).toBe("none");
      expect(doc.ipc?.unix_sockets).toEqual([]);
    }
    expect(first).not.toHaveProperty("relay_dns_upstream");
    expect(first).not.toHaveProperty("relay_resolv_conf");

    expect(state.spawns).toBe(1);
    expect(state.closed).toBe(1);
    await expect(fs.access(first.relay_control_socket as string)).rejects.toThrow();
    expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_command_network")).toBe(false);
  });
});
