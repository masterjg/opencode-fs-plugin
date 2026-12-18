import { describe, it } from "vitest";
import { type MutationCase, withFixture } from "./security-path-support-fixtures.js";
import { MUTATION_CASES_A } from "./security-path-support-cases-a.js";
import { MUTATION_CASES_B } from "./security-path-support-cases-b.js";
import { MUTATION_CASES_C } from "./security-path-support-cases-c.js";
import { resolvesSandboxRoot } from "./security-path-support-cases-root.js";

const MUTATION_CASES: readonly MutationCase[] = [
  ...MUTATION_CASES_A,
  ...MUTATION_CASES_B,
  ...MUTATION_CASES_C,
];

describe("sandbox root resolution", () : void => {
  it('returns the sandbox root for resolveForCreate(".")', resolvesSandboxRoot);
});

describe("final symlink mutation gating", () : void => {
  for (const [name, run] of MUTATION_CASES) {
    it(name, async () : Promise<void> => await withFixture(run));
  }
});
