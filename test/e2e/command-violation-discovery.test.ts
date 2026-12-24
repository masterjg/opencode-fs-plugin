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
import { loadProcageMock } from './command-mock-procage.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { REJECTION_SCENARIOS } from './command-relay-support-violation-scenarios.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { VIOLATION_SCENARIOS } from './command-relay-support-violation-rows.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> => await loadProcageMock('violation'));

aroundRuntime((): { violationState: ReturnType<typeof emptyState> } => ({ violationState: emptyState() }));

/** Parses the tool stdout as JSON. */
const parsed = function parsed(result: DeepReadonly<RunSpecResult<unknown>>): Record<string, unknown> {
  const text: string = result.result.stdout.toString();
  const record: Record<string, unknown> = jsonRecordOf(text, 'command output');
  return record;
};

/** Runs `node -e ""` against a sandbox with `node` allowed. */
const runNodeCommand = async (
  sb: DeepReadonly<Sandbox>,
  extra?: DeepReadonly<RunSpecOptions>,
): Promise<RunSpecResult<unknown>> => {
  const args: string[] = ['-e', ''];
  const input: { args: string[]; command: string } = { args, command: 'node' };
  const options: RunSpecOptions = { allowCommands: ['node'], ...extra ?? {} };
  const result: RunSpecResult<unknown> = await runSpec(
    commandTool,
    input,
    sb,
    options,
  );
  return result;
};

type ScenarioRunner = (scenario: DeepReadonly<ViolationScenario>) => Promise<void>;
type RequestCheck = NonNullable<ViolationScenario['checks']['request']>;

/** Checks whether the expected external-directory request was recorded. */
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
  const sb: Sandbox = (await makeSandbox('fs-command-violation-')).sb;
  const signal: AbortSignal = controller.signal;
  await expect(runNodeCommand(sb, { signal })).rejects.toMatchObject({ code: 'interrupted' });
  expect(violationState()).toMatchObject({
    closed: mv('magic0'),
    kill: mv('magic0'),
    spawns: mv('magic0'),
  });
};

type NamedEntry = readonly [string, () => Promise<void>];

/** Wraps each named scenario with its asynchronous runner. */
const scenarioEntries = function scenarioEntries<T extends { readonly name: string }>(
  scenarios: readonly DeepReadonly<T>[],
  run: (scenario: DeepReadonly<T>) => Promise<void>,
): NamedEntry[] {
  return scenarios.map((scenario: DeepReadonly<T>): NamedEntry => {
    const body = async (): Promise<void> => await run(scenario);
    const entry: NamedEntry = [scenario.name, body];
    return entry;
  });
};

describe('command proxy violation discovery', (): void => {
  const entries: NamedEntry[] = [
    ...scenarioEntries(VIOLATION_SCENARIOS, runViolationScenario),
    ['fails as interrupted when the abort arrived before the spawn', runAbortBeforeSpawn],
    ...scenarioEntries(REJECTION_SCENARIOS, runRejectionScenario),
  ];
  entries.forEach(([name, run]: NamedEntry): void => {
    it(name, run);
  });
});
