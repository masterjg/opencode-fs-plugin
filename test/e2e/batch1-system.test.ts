import { describe, expect, it } from "vitest";
import * as os from "node:os";
import type { Sandbox } from "../../src/core/sandbox.js";
import type { ToolSpec } from "../../src/core/types.js";
import { dateTool } from "../../src/tools/date.js";
import { findmntTool } from "../../src/tools/findmnt.js";
import { idTool } from "../../src/tools/id.js";
import { mountpointTool } from "../../src/tools/mountpoint.js";
import { unameTool } from "../../src/tools/uname.js";
import { uptimeTool } from "../../src/tools/uptime.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";

/** Describe and test titles for each probe key. */
const TITLES = {
  identity: ["id, uname and uptime", "prints identity fields"],
  system: ["id, uname and uptime", "prints uname and uptime fields"],
  date: ["date", "formats parsed dates"],
  mounts: ["findmnt and mountpoint", "lists mounts with filters"],
  mountpoint: ["findmnt and mountpoint", "detects mount points and quiet failures"],
} as const satisfies Record<string, readonly [string, string]>;

type ProbeKey = keyof typeof TITLES;

/** One asserted tool invocation, tagged with its owning probe key. */
interface Probe {
  /** Test that the invocation belongs to. */
  readonly key: ProbeKey;
  /** Runs the tool and applies its assertions. */
  readonly run: (sb: Sandbox) => Promise<void>;
}

/**
 * Builds one probe row from an expected success or an expected error code.
 *
 * @param key - Owning test key.
 * @param spec - Tool under test.
 * @param input - Raw tool input, or a factory resolved with the test sandbox.
 * @param expectation - Assertions for a successful run, or the expected error code.
 * @returns The probe row.
 */
function probe<I>(key: ProbeKey, spec: ToolSpec<I>, input: unknown, expectation: ((result: RunSpecResult<I>) => void) | string): Probe {
  return {
    key,
    run: async (sb: Sandbox) : Promise<void> => {
      const raw: unknown = typeof input === "function" ? (input as (sandbox: Sandbox) => unknown)(sb) : input;
      const pending: Promise<RunSpecResult<I>> = runSpec(spec, raw, sb);
      if (typeof expectation === "string") {
        await expect(pending).rejects.toMatchObject({ code: expectation });
        return;
      }
      expectation(await pending);
    },
  };
}

const ROWS: readonly Probe[] = [
  probe("identity", idTool, {}, (r) => expect(r.result.stdout.toString()).toContain(`uid=${process.getuid?.() ?? 0}`)),
  probe("identity", idTool, { only: "user" }, (r) => expect(r.result.stdout.toString().trim()).toBe(String(process.getuid?.() ?? 0))),
  probe("identity", idTool, { only: "group" }, (r) => expect(r.result.stdout.toString().trim()).toBe(String(process.getgid?.() ?? 0))),
  probe("identity", idTool, { only: "groups" }, (r) => expect(r.result.stdout.toString().trim().split(" ").length).toBeGreaterThan(0)),
  probe("system", unameTool, {}, (r) => expect(r.result.stdout.toString()).toContain(os.hostname())),
  probe("system", unameTool, { kernel: true }, (r) => expect(r.result.stdout.toString().trim()).toBe(os.type())),
  probe("system", unameTool, { machine: true }, (r) => expect(r.result.stdout.toString().trim()).toBe(os.machine())),
  probe("system", uptimeTool, {}, (r) => expect(r.result.stdout.toString()).toMatch(/^\d+\.\d{2} seconds/)),
  probe("system", uptimeTool, { pretty: true, loadAverage: true }, (r) => expect(r.result.stdout.toString()).toMatch(/^up .*load average: /)),
  probe("date", dateTool, { value: "@0", utc: true }, (r) => expect(r.result.stdout.toString()).toBe("1970-01-01T00:00:00.000Z\n")),
  probe("date", dateTool, { value: "@0", format: "unix" }, (r) => expect(r.result.stdout.toString()).toBe("0\n")),
  probe("date", dateTool, { value: "@0", format: "rfc" }, (r) => expect(r.result.stdout.toString()).toContain("Thu, 01 Jan 1970")),
  probe("date", dateTool, { value: "@0", format: "date" }, (r) => expect(r.result.stdout.toString().length).toBeGreaterThan(0)),
  probe("date", dateTool, { value: "2020-01-02T03:04:05Z" }, (r) => expect(r.result.stdout.toString()).toMatch(/^2020-01-0[12]T/)),
  probe("date", dateTool, { value: "not-a-date" }, "invalid"),
  probe("mounts", findmntTool, { noHeader: true }, (r) => expect(r.result.metadata.mounts).toBeGreaterThan(0)),
  probe("mounts", findmntTool, { paths: ["/"], noHeader: true }, (r) => expect(r.result.stdout.toString()).toContain("/")),
  probe("mounts", findmntTool, { fsType: "proc", noHeader: true }, (r) => expect(r.result.metadata.mounts).toBeGreaterThan(0)),
  probe("mounts", findmntTool, { fsType: "definitely-not-a-fs", noHeader: true }, (r) => expect(r.result.stdout.toString()).toBe("")),
  probe("mountpoint", mountpointTool, { paths: ["/"] }, (r) => expect(r.result.stdout.toString()).toContain("/ is a mountpoint")),
  probe("mountpoint", mountpointTool, (sb: Sandbox) => ({ paths: [sb.root] }), (r) => { expect(r.result.stdout.toString()).toContain("is not a mountpoint"); expect(r.result.exitCode).toBe(1); }),
  probe("mountpoint", mountpointTool, (sb: Sandbox) => ({ paths: [sb.root], quiet: true }), (r) => { expect(r.result.stdout.toString()).toBe(""); expect(r.result.exitCode).toBe(1); }),
  probe("mountpoint", mountpointTool, { paths: ["missing"] }, "not-found"),
];

for (const [key, [group, test]] of Object.entries(TITLES)) {
  describe(group, () : void => {
    it(test, async () : Promise<void> => {
      const { sb }: { root: string; sb: Sandbox } = await makeSandbox("fs-batch1-system-");
      for (const row of ROWS) if (row.key === key) await row.run(sb);
    });
  });
}
