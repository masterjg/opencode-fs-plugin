import { aroundEach, describe, it, vi } from "vitest";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { namedKey28, namedKey29, namedKey59 } from "../named-keys.js";
import { CASES } from "./command-relay-support-success-cases.js";
import { magic0 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { runCase } from "./command-relay-support-success-fixtures.js";

type TestBody = () => ((Promise<void>));

vi.mock("procage", async (): ((Promise<Record<string, unknown>>)) => {
  const { Cage: cage } = await import("./command-relay-support-success-cage.js");
  const { CapabilityGapError: gapError, POLICY_MOCK } = await import("./command-relay-support-success-gap-policy.js");
  return { [namedKey28]: cage, [namedKey29]: gapError, [namedKey59]: POLICY_MOCK };
});

aroundEach(async (runTest: TestBody): ((Promise<void>)) => {
  const runtime = { ...getRuntime(), relayState: { closed: magic0, spawnEnv: NO_VALUE } };
  await withRuntime(runtime, runTest);
});

describe("command relay success", (): ((void)) => {
  for (const entry of CASES) {
    it(entry.name, async (): ((Promise<void>)) => await runCase(entry));
  }
});
