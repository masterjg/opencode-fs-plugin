import * as fs from "node:fs/promises";
import * as os from "node:os";
import { aroundEach, describe, it } from "vitest";
import { defineToolCases, type ToolCase } from "../cases.js";
import { type FaultRuntime, faultRuntime } from "./tool-fault-mapping-proxy.js";
import { harness, type Row, type Scenario } from "./tool-fault-mapping-harness.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { magic0o022 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { withRuntime } from "../../src/core/runtime.js";

/**
 * Builds the per-test runtime with mutable fault, fetch and root state.
 *
 * @returns The fault-injection runtime.
 */
const makeRuntime = function makeRuntime(): FaultRuntime {
  return {
    clearTimeout: (handle: DeepReadonly<NodeJS.Timeout | undefined>): void => globalThis.clearTimeout(handle),
    env: { ...process.env },
    faults: [],
    fetch: async (): Promise<Response> => {
      await Promise.resolve();
      const next: Response | undefined = faultRuntime().fetchResponses.shift();
      if (next === NO_VALUE) {throw new Error("unexpected fetch");}
      return next;
    },
    fetchResponses: [],
    fs,
    homedir: (): string => os.homedir(),
    now: (): number => Date.now(),
    randomBytes: (size: number): Buffer => Buffer.alloc(size),
    roots: [],
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    tmpdir: (): string => os.tmpdir(),
    umask: (): number => magic0o022,
  };
};

/**
 * Registers aroundEach with the fault runtime.
 */
export const installFaultRuntime = function installFaultRuntime(): void {
  aroundEach(async (runTest: () => Promise<void>): Promise<void> => {
    const runtime: FaultRuntime = makeRuntime();
    try {
      await withRuntime(runtime, runTest);
    } finally {
      await harness.clean(runtime.roots);
    }
  });
};

/**
 * Registers one group of tool case rows.
 *
 * @param groups - Title and rows per group.
 */
export const defineFaultGroups = function defineFaultGroups(groups: DeepReadonly<readonly (readonly [string, readonly Row[]])[]>): void {
  groups.forEach(([title, rows]: DeepReadonly<readonly [string, readonly Row[]]>) : void => {
    defineToolCases(title, async () => await harness.setup(), rows.map((row: DeepReadonly<Row>): ToolCase => harness.case(row)));
  });
};

/**
 * Registers one group of named scenarios.
 *
 * @param groups - Title and scenarios per group.
 */
export const defineScenarioGroups = function defineScenarioGroups(groups: DeepReadonly<readonly (readonly [string, readonly Scenario[]])[]>): void {
  for (const [title, scenarios] of groups) {
    describe(title, () : void => {
      for (const [name, body] of scenarios) {
        it(name, async (): Promise<void> => {
          await body(await harness.setup());
        });
      }
    });
  }
};
