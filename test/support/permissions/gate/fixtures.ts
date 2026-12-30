import type { Harness as GateHarness } from '@support/permissions/gate/harness.js';
import type { Outcome as GateOutcome } from '@support/permissions/gate/outcome.js';
import { makeGateHarness } from '@support/permissions/gate/make-gate-harness.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import { defaults as permissionGateDefaults } from '@support/permissions/gate/defaults.js';
import type { Reader as PermissionRulesReader } from '@/core/permissions/rule/reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TestRuntime } from '@support/test-runtime.js';

interface RequestSummary {
  readonly action: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
}

interface SandboxFixtureContext {
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
}

interface OutsideFixture extends SandboxFixtureContext {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly outsideDir: string;
  readonly outsideFile: string;
  readonly root: string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/**
 * Handles the harness for fixture operation.
 *
 * @param action The action input.
 * @param fixture The fixture input.
 * @param rulesReader The rules reader input.
 * @returns The resulting value.
 */
const harnessForFixture = (
  action: string,
  fixture: Ro<SandboxFixtureContext>,
  rulesReader?: Ro<PermissionRulesReader>,
): GateHarness => makeGateHarness(
  action,
  fixture.sandbox,
  fixture.runtime,
  rulesReader,
);

/**
 * Handles the only outcome operation.
 *
 * @param outcomes The outcomes input.
 * @returns The resulting value.
 */
const onlyOutcome = (outcomes: readonly GateOutcome[]): GateOutcome => {
  const result: GateOutcome | undefined = outcomes[SequenceIndexes.first];
  if (typeof result === 'undefined') {
    throw new Error('gate fixture did not produce an outcome');
  }
  return result;
};

/**
 * Handles the with internal gate operation.
 *
 * @param action The action input.
 * @param run The run input.
 * @param rulesReader The rules reader input.
 * @returns The resulting value.
 */
const withInternalGate = async (
  action: string,
  run: (harness: Ro<GateHarness>) => Promise<GateOutcome>,
  rulesReader?: Ro<PermissionRulesReader>,
): Promise<GateOutcome> => {
  const outcomes: GateOutcome[] = [];
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    outcomes.push(await run(harnessForFixture(
      action,
      fixture,
      rulesReader,
    )));
  });
  return onlyOutcome(outcomes);
};

/**
 * Handles the with internal gate void operation.
 *
 * @param action The action input.
 * @param run The run input.
 * @param rulesReader The rules reader input.
 */
const withInternalGateVoid = async (
  action: string,
  run: (harness: Ro<GateHarness>) => Promise<void>,
  rulesReader?: Ro<PermissionRulesReader>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await run(harnessForFixture(
      action,
      fixture,
      rulesReader,
    ));
  });
};

/**
 * Handles the with outside gate operation.
 *
 * @param action The action input.
 * @param run The run input.
 * @returns The resulting value.
 */
const withOutsideGate = async (
  action: string,
  run: (harness: Ro<GateHarness>, fixture: Ro<OutsideFixture>) => Promise<GateOutcome>,
): Promise<GateOutcome> => {
  const outcomes: GateOutcome[] = [];
  await sandboxSupport.withSandboxOutside(async (fixture): Promise<void> => {
    outcomes.push(await run(harnessForFixture(action, fixture), fixture));
  });
  return onlyOutcome(outcomes);
};

/**
 * Handles the summarize operation.
 *
 * @param requests The requests input.
 * @returns The resulting value.
 */
const summarize = (requests: readonly PermissionAssertInput[]): readonly RequestSummary[] => requests.map(
  (request: PermissionAssertInput): RequestSummary => ({
    action: request.action,
    resources: [...request.resources],
    save: [...request.save],
  }),
);

/**
 * Handles the expected operation.
 *
 * @param action The action input.
 * @param resources The resources input.
 * @returns The resulting value.
 */
const expected = (action: string, resources: readonly string[]): RequestSummary => ({
  action,
  resources,
  save: resources,
});

/**
 * Handles the outcome operation.
 *
 * @param name The name input.
 * @param expectations The expectations input.
 * @param requests The requests input.
 * @returns The resulting value.
 */
const outcome = (
  name: string,
  expectations: readonly RequestSummary[],
  requests: readonly PermissionAssertInput[],
): GateOutcome => ({
  expected: expectations,
  name,
  raw: [...requests],
  requests: summarize(requests),
});

/**
 * Shared permission gate harness and scenario outcome factory.
 */
export const fixtures = {
  context: permissionGateDefaults.context,
  expected,
  expectedRules: permissionGateDefaults.expectedRules,
  outcome,
  withInternalGate,
  withInternalGateVoid,
  withOutsideGate,
};
