import { describe, it, vi } from "vitest";
import { aroundRuntime } from "./command-mock-runtime.js";
import { CASES } from "./command-relay-support-success-cases.js";
import { magic0 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { runCase } from "./command-relay-support-success-fixtures.js";

vi.mock("procage", async (): ((Promise<Record<string, unknown>>)) =>
  (await import("./command-mock-procage.js")).procageMock("success"));

aroundRuntime((): { relayState: { closed: number; spawnEnv: typeof NO_VALUE } } => (
  { relayState: { closed: magic0, spawnEnv: NO_VALUE } }
));

describe("command relay success", (): ((void)) => {
  for (const entry of CASES) {
    it(entry.name, async (): ((Promise<void>)) => await runCase(entry));
  }
});
