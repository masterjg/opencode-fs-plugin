import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { makeOutside, makeRoot, runSpec } from "../helpers.js";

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

const state: MockState = vi.hoisted<MockState>(() : { violations: never[]; kill: number; closed: number; spawns: number; calls: never[]; } => ({
  violations: [],
  kill: 0,
  closed: 0,
  spawns: 0,
  calls: [],
}));

vi.mock("procage", async () : Promise<{ Policy: typeof Policy; Cage: typeof Cage; CapabilityGapError: typeof CapabilityGapError; }> => {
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
    fromJSON: () => Record<string, never>;
  } = {
    preset: (): { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } } => ({
      toJSON: (): { fs: never[]; net: string; ipc: { unix_sockets: never[] } } => ({
        fs: [],
        net: "none",
        ipc: { unix_sockets: [] },
      }),
    }),
    fromJSON: (): Record<string, never> => ({}),
  };

  /** Mock cage that optionally fails or aborts on construction. */
  class Cage {
    /**
     * Records the call and applies the configured failure mode.
     *
     * @param {unknown} _policy
     * @param {Record<string, unknown>} [options]
     */
    constructor(_policy: unknown, options: Record<string, unknown> = {}) {
      state.calls.push(options);
      if (state.gapOnFirst === true && state.calls.length === 1) {
        throw new CapabilityGapError("capability gaps: net-relay unsupported", [
          { construct: "net-relay", kind: "unsupported" },
        ]);
      }
      if (state.rejectCage === true) throw new Error("bad policy");
      state.abortInCage?.abort();
    }

    /**
     * Returns the configured violations with a canned child result.
     *
     * @returns {Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<ViolationLike[]>; kill: () => void; close: () => void; }>}
     */
    async spawn(): Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<ViolationLike[]>; kill: () => void; close: () => void; }> {
      state.spawns++;
      return {
        output: async () : Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: false; }> => ({
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          exitCode: 0,
          signal: null,
          timedOut: false,
        }),
        violations: async () : Promise<ViolationLike[]> => state.violations,
        kill: () : void => {
          state.kill++;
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
  state.violations = [];
  state.abortInCage = undefined;
  state.rejectCage = undefined;
  state.gapOnFirst = undefined;
  state.kill = 0;
  state.closed = 0;
  state.spawns = 0;
  state.calls.length = 0;
});

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Creates an empty sandbox.
 *
 * @returns {Promise<{ root: string; sb: Sandbox }>}
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot("fs-command-violation-");
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

/**
 * Parses the tool stdout as JSON.
 *
 * @param {{ result: { stdout: Buffer } }} result
 * @returns {Record<string, unknown>}
 */
function parsed(result: { result: { stdout: Buffer } }): Record<string, unknown> {
  return JSON.parse(result.result.stdout.toString()) as Record<string, unknown>;
}

/**
 * Builds a relay denial violation fixture.
 *
 * @param {string} target
 * @returns {ViolationLike}
 */
const relayDenial: (target: string) => ViolationLike = (target: string): ViolationLike => ({
  pid: 0,
  process: "relay",
  operation: "network-outbound",
  target,
  deniedBy: "permission denied",
  repeats: 1,
  message: `relay denied ${target}`,
});

/**
 * Builds a filesystem denial violation fixture.
 *
 * @param {string} target
 * @param {string} [operation]
 * @returns {ViolationLike}
 */
const filesystemDenial: (target: string, operation?: string) => ViolationLike = (target: string, operation: string = "file-write-data"): ViolationLike => ({
  pid: 123,
  process: "node",
  operation,
  target,
  deniedBy: "seatbelt",
  repeats: 1,
  message: `node denied ${operation} ${target}`,
});

describe("command relay violation discovery", () : void => {
  it("reports a path-like relay target without granting it as a path", async () : Promise<void> => {
    state.violations = [relayDenial("/home/marius/private.example")];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "external_directory" &&
          request.resources.some((resource: string) : boolean => resource.includes("private.example")),
      ),
    ).toBe(false);
    expect(body.externalPaths).toEqual([]);
    expect(body.sandboxBlocked).toBe(true);
    expect(body.violations).toContainEqual(
      expect.objectContaining({ operation: "network-outbound", target: "/home/marius/private.example" }),
    );
  });

  it("auto-approves a structured filesystem violation", async () : Promise<void> => {
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const file: string = path.join(outside.dir, "granted.txt");
    await fs.writeFile(file, "x");
    state.violations = [filesystemDenial(file)];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(body.externalPaths).toEqual([outside.dir]);
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "external_directory" &&
          request.resources.includes(`${outside.dir}/*`),
      ),
    ).toBe(true);
    expect(state.calls).toHaveLength(2);
  });

  it("auto-approves the nearest existing ancestor of a structured missing path", async () : Promise<void> => {
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const missing: string = path.join(
      outside.dir,
      "missing",
      "nested",
      "file.txt",
    );
    state.violations = [filesystemDenial(missing)];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(body.externalPaths).toEqual([outside.dir]);
    expect(state.calls).toHaveLength(2);
  });

  it("skips a structured target whose stat fails", async () : Promise<void> => {
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const link: string = path.join(outside.dir, "dangling");
    await fs.symlink("missing-target", link);
    state.violations = [filesystemDenial(link)];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(body.externalPaths).toEqual([]);
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "external_directory" &&
          request.resources.some((resource: string) : boolean => resource.includes(outside.dir)),
      ),
    ).toBe(false);
    expect(state.calls).toHaveLength(1);
  });

  it("ignores a structured target whose only ancestor is the filesystem root", async () : Promise<void> => {
    const target: string = `/oc-fs-command-missing-${process.pid}/file.txt`;
    state.violations = [filesystemDenial(target)];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(body.externalPaths).toEqual([]);
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "external_directory" &&
          request.resources.some((resource: string) : boolean => resource.includes("oc-fs-command-missing")),
      ),
    ).toBe(false);
    expect(state.calls).toHaveLength(1);
  });

  it("does not grant write access for read or exec path violations", async () : Promise<void> => {
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const file: string = path.join(outside.dir, "secret.txt");
    state.violations = [
      filesystemDenial(file, "file-read-data"),
      filesystemDenial(file, "process-exec"),
      filesystemDenial(file, "network-outbound"),
      filesystemDenial(file, "unknown-operation"),
    ];
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      {
        allowCommands: ["node"],
      },
    );
    const body: Record<string, unknown> = parsed(result);

    expect(body.externalPaths).toEqual([]);
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean =>
          request.action === "external_directory" &&
          request.resources.some((resource: string) : boolean => resource.includes(outside.dir)),
      ),
    ).toBe(false);
    expect(body.violations).toHaveLength(4);
    expect(state.calls).toHaveLength(1);
  });

  it("fails as interrupted when the abort arrived before the spawn", async () : Promise<void> => {
    const controller: AbortController = new AbortController();
    state.abortInCage = controller;
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    expect(state.spawns).toBe(0);
    expect(state.kill).toBe(0);
    expect(state.closed).toBe(0);
  });

  it("surfaces a policy rejection instead of hiding it behind the relay", async () : Promise<void> => {
    state.rejectCage = true;
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        { allowCommands: ["node"] },
      ),
    ).rejects.toMatchObject({ code: "unsupported", message: expect.stringMatching(/exec policy rejected/) });
  });

  it("surfaces a policy rejection on the networking-off fallback too", async () : Promise<void> => {
    state.gapOnFirst = true;
    state.rejectCage = true;
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        { allowCommands: ["node"] },
      ),
    ).rejects.toMatchObject({ code: "unsupported", message: expect.stringMatching(/exec policy rejected/) });
    expect(state.calls).toHaveLength(2);
    expect(state.calls[0]).toHaveProperty("relay_control_socket");
    expect(state.calls[1]).not.toHaveProperty("relay_control_socket");
  });

  it.runIf(process.platform === "linux")(
    "runs with networking off when the relay control server cannot start",
    async () : Promise<void> => {
      const { root, sb }: { root: string; sb: Sandbox; } = await setup();
      const blocker: string = path.join(root, "not-a-directory");
      await fs.writeFile(blocker, "x");
      const original: string | undefined = process.env.TMPDIR;
      process.env.TMPDIR = path.join(blocker, "nested");
      try {
        const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
          commandTool,
          { command: "node", args: ["-e", ""] },
          sb,
          {
            allowCommands: ["node"],
            tmpdir: root,
          },
        );
        const body: Record<string, unknown> = parsed(result);

        expect(body).toMatchObject({
          exitCode: 0,
          network: false,
          networkMode: "disabled",
        });
        expect(body.networkReason).toMatch(/relay control server failed to start/);
        expect(state.calls).toHaveLength(1);
        expect(state.calls[0]).not.toHaveProperty("relay_control_socket");
        expect(state.calls[0]).not.toHaveProperty("relay_run_id");
      } finally {
        if (original === undefined) delete process.env.TMPDIR;
        else process.env.TMPDIR = original;
      }
    },
  );
});
