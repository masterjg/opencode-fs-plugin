import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { emptyState, violationState } from './command-relay-support-violation-state.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type {
  PreparedTarget,
  RejectionScenario,
  ViolationScenario,
} from './command-relay-support-violation-model.js';
import { aroundRuntime } from './command-mock-runtime.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { jsonRecordOf } from '../values.js';
import { magic0 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { REJECTION_SCENARIOS } from './command-relay-support-violation-scenarios.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { VIOLATION_SCENARIOS } from './command-relay-support-violation-rows.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> => {
  const mock = await import('./command-mock-procage.js');
  return mock.procageMock('violation');
});

aroundRuntime((): { violationState: ReturnType<typeof emptyState> } => ({ violationState: emptyState() }));

/** Parses the tool stdout as JSON. */
const parsed = function parsed(result: DeepReadonly<RunSpecResult<unknown>>): Record<string, unknown> {
  return jsonRecordOf(result.result.stdout.toString(), 'command output');
};

/** Runs `node -e ""` against a sandbox with `node` allowed. */
const runNodeCommand = async function runNodeCommand(
  sb: DeepReadonly<Sandbox>,
  extra: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  const input: { args: string[]; command: string } = { args: ['-e', ''], command: 'node' };
  const options: RunSpecOptions = { allowCommands: ['node'], ...extra };
  return await runSpec(
    commandTool,
    input,
    sb,
    options,
  );
};

type ScenarioRunner = (scenario: DeepReadonly<ViolationScenario>) => Promise<void>;
type RequestCheck = NonNullable<ViolationScenario['checks']['request']>;

/**
 * Checks whether the expected external-directory request was recorded.
 *
 * @param result - Command run result.
 * @param check - Expected request shape.
 * @param prepared - Scenario target.
 * @returns Whether the matching request was granted.
 */
const requestCheckPassed = (
  result: DeepReadonly<RunSpecResult<unknown>>,
  check: DeepReadonly<RequestCheck>,
  prepared: DeepReadonly<PreparedTarget>,
): boolean => {
  const needle: string = check.needle(prepared);
  const exact: boolean = check.exact ?? false;
  return result.requests.some(
    (request: DeepReadonly<PermissionAssertInput>): boolean => {
      if (exact) {
        return request.action === 'external_directory' && request.resources.includes(needle);
      }
      return request.action === 'external_directory'
        && request.resources.some((resource: string): boolean => resource.includes(needle));
    },
  );
};

/** Exercises one violation scenario and applies its checks. */
const runViolationScenario: ScenarioRunner = async (scenario: DeepReadonly<ViolationScenario>): Promise<void> => {
  const prepared: PreparedTarget = await scenario.prepare();
  violationState().violations = scenario.violations(prepared.target);
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-violation-');
  const result: DeepReadonly<RunSpecResult<unknown>> = await runNodeCommand(sb);
  const body: Record<string, unknown> = parsed(result);
  const paths: string[] = scenario.checks.external === 'directory' ? [prepared.directory ?? ''] : [];
  expect(body.externalPaths).toEqual(paths);
  if (scenario.checks.sandboxBlocked !== NO_VALUE) {
    expect(body.sandboxBlocked).toBe(scenario.checks.sandboxBlocked);
  }
  if (scenario.checks.violationCount !== NO_VALUE) {
    expect(body.violations).toHaveLength(scenario.checks.violationCount);
  }
  if (scenario.checks.violation !== NO_VALUE) {
    expect(body.violations).toContainEqual(expect.objectContaining(scenario.checks.violation));
  }
  const requestCheck = scenario.checks.request;
  if (requestCheck !== NO_VALUE) {
    const passed: boolean = requestCheckPassed(
      result,
      requestCheck,
      prepared,
    );
    expect(passed).toBe(requestCheck.granted);
  }
  expect(violationState().calls).toHaveLength(scenario.checks.calls);
};

/** Applies one rejection scenario and checks the policy error and cage calls. */
const runRejectionScenario = async (scenario: DeepReadonly<RejectionScenario>): Promise<void> => {
  scenario.arrange();
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-violation-');
  const run: Promise<RunSpecResult<unknown>> = runNodeCommand(sb);
  await expect(run).rejects.toMatchObject({ code: 'unsupported' });
  await expect(run).rejects.toThrow(/exec policy rejected/u);
  scenario.verify?.(violationState().calls);
};

/** Asserts an abort before spawn fails as interrupted without a child. */
const runAbortBeforeSpawn = async function runAbortBeforeSpawn(): Promise<void> {
  const controller: AbortController = new AbortController();
  violationState().abortInCage = controller;
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-violation-');
  await expect(runNodeCommand(sb, { signal: controller.signal })).rejects.toMatchObject({ code: 'interrupted' });
  expect(violationState()).toMatchObject({
    closed: magic0,
    kill: magic0,
    spawns: magic0,
  });
};

describe('command proxy violation discovery', (): void => {
  for (const scenario of VIOLATION_SCENARIOS) {
    it(scenario.name, async (): Promise<void> => await runViolationScenario(scenario));
  }

  it('fails as interrupted when the abort arrived before the spawn', runAbortBeforeSpawn);

  for (const scenario of REJECTION_SCENARIOS) {
    it(scenario.name, async (): Promise<void> => await runRejectionScenario(scenario));
  }
});
