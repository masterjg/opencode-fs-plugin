import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { PermissionGate, type PermissionAssertInput, type PermissionContext } from "../../src/core/permissions.js";
import type { ResolvedTarget, Sandbox } from "../../src/core/sandbox.js";
import { makeOutside, makeSandbox } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

interface RequestExpectation {
  readonly action?: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
}

type GateExpectations = readonly (RequestExpectation | undefined)[];

interface GateHarness {
  readonly sb: Sandbox;
  readonly gate: PermissionGate;
  readonly requests: PermissionAssertInput[];
}

interface GateCase {
  readonly name: string;
  readonly action: string;
  /** Runs the gate calls and returns the request fields to assert, by index. */
  readonly run: (harness: GateHarness) => Promise<GateExpectations>;
  /** Whether the original test also asserted the total request count. */
  readonly exactCount?: boolean;
}

const GATE_CONTEXT: PermissionContext = {
  sessionID: "s",
  agent: "a",
  messageID: "m",
  id: "i",
};

/**
 * Creates a sandbox with a gate that records permission requests.
 *
 * @param action - Permission action asserted by the gate.
 * @returns The sandbox, gate, and recorded requests.
 */
async function makeGate(action: string): Promise<GateHarness> {
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-plugin-gate-");
  const requests: PermissionAssertInput[] = [];
  const gate: PermissionGate = new PermissionGate(
    GATE_CONTEXT,
    action,
    sb.resource.bind(sb),
    async (request: PermissionAssertInput) : Promise<void> => {
      requests.push(request);
    },
  );
  return { sb, gate, requests };
}

/**
 * Applies the per-index request assertions for one case.
 *
 * @param requests - Recorded permission requests.
 * @param expected - Expected fields per request index; `undefined` skips it.
 */
function expectRequests(
  requests: readonly PermissionAssertInput[],
  expected: GateExpectations,
): void {
  expected.forEach((item: RequestExpectation | undefined, index: number) : void => {
    if (item !== undefined) expect(requests[index]).toMatchObject(item);
  });
}

/**
 * Builds the permission gate case table.
 *
 * @returns One row per original test.
 */
function gateCases(): readonly GateCase[] {
  return [
    { name: "asserts internal paths relative to the project", action: "fs_cp", exactCount: true, run: async ({ gate, sb }: GateHarness) : Promise<GateExpectations> => {
      const target: ResolvedTarget = await sb.resolveForCreate("dir/file");
      await gate.assert([{ target, boundary: target.full }]);
      return [{ action: "fs_cp", resources: ["dir/file"], save: ["dir/file"] }];
    } },
    { name: "asserts external boundaries and repository save roots", action: "fs_rm", exactCount: true, run: async ({ gate, sb }: GateHarness) : Promise<GateExpectations> => {
      const outside: { dir: string; file: string; } = await makeOutside();
      await fs.mkdir(path.join(outside.dir, ".git"));
      runtimeRoots().push(outside.dir);
      const target: ResolvedTarget = await sb.resolveExisting(outside.file);
      await gate.assert([{ target, boundary: outside.dir }]);
      return [
        { action: "external_directory", resources: [`${outside.dir}/*`], save: [`${outside.dir}/*`] },
        { action: "fs_rm", resources: [outside.file], save: [outside.file] },
      ];
    } },
    { name: "deduplicates resources and boundaries", action: "fs_cp", exactCount: true, run: async ({ gate, sb }: GateHarness) : Promise<GateExpectations> => {
      const outside: { dir: string; file: string; } = await makeOutside();
      runtimeRoots().push(outside.dir);
      const a: ResolvedTarget = await sb.resolveExisting(outside.file);
      const b: ResolvedTarget = await sb.resolveExisting(outside.file);
      await gate.assert([{ target: a, boundary: outside.dir }, { target: b, boundary: outside.dir }]);
      return [undefined, { resources: [outside.file], save: [outside.file] }];
    } },
    { name: "asserts a wildcard action for an empty target list", action: "fs_pipe", run: async ({ gate }: GateHarness) : Promise<GateExpectations> => {
      await gate.assert([]);
      return [{ action: "fs_pipe", resources: ["*"], save: ["*"] }];
    } },
    { name: "asserts trusted tool paths without an external gate", action: "fs_mktemp", run: async ({ gate }: GateHarness) : Promise<GateExpectations> => {
      await gate.assertTrusted(["/tmp/opencode/*"]);
      // An empty list is a deliberate wildcard, not a broadening of a list.
      await gate.assertTrusted([]);
      return [
        { action: "fs_mktemp", resources: ["/tmp/opencode/*"], save: ["/tmp/opencode/*"] },
        { resources: ["*"], save: ["*"] },
      ];
    } },
    { name: "saves an exact trusted host instead of a wildcard", action: "fs_command_network", run: async ({ gate }: GateHarness) : Promise<GateExpectations> => {
      await gate.assertTrusted(["registry.npmjs.org"]);
      return [{ action: "fs_command_network", resources: ["registry.npmjs.org"], save: ["registry.npmjs.org"] }];
    } },
    { name: "keeps a caller-supplied wildcard resource as a wildcard save", action: "fs_uname", run: async ({ gate }: GateHarness) : Promise<GateExpectations> => {
      await gate.assertTrusted(["*"]);
      return [{ resources: ["*"], save: ["*"] }];
    } },
    { name: "saves an exact path resource from assert", action: "fs_tar", run: async ({ gate, sb }: GateHarness) : Promise<GateExpectations> => {
      const target: ResolvedTarget = await sb.resolveForCreate("archive.tar");
      await gate.assert([{
        target,
        boundary: target.full,
        resource: "archive.tar",
      }]);
      return [{ action: "fs_tar", resources: ["archive.tar"], save: ["archive.tar"] }];
    } },
  ];
}

describe("PermissionGate", () : void => {
  gateCases().forEach((item: GateCase) : void => {
    it(item.name, async () : Promise<void> => {
      const harness: GateHarness = await makeGate(item.action);
      const expected: GateExpectations = await item.run(harness);
      if (item.exactCount === true) expect(harness.requests).toHaveLength(expected.length);
      expectRequests(harness.requests, expected);
    });
  });
});
