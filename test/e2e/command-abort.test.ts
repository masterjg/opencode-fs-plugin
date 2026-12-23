import {
  type AbortCounters,
  abortRuntime,
  type AbortState,
  COUNTER_NAMES,
  freshState,
} from './command-abort-support-state.js';
import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import {
  type Scenario,
  SCENARIOS,
} from './command-abort-support-scenarios.js';
import { aroundRuntime } from './command-mock-runtime.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { jsonRecordOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> => {
  const mock = await import('./command-mock-procage.js');
  return mock.procageMock('abort');
});

aroundRuntime((): { abortState: AbortState } => ({ abortState: freshState() }));

interface AbortFixture {
  controller: AbortController;
  sb: Sandbox;
}

/**
 * Creates a sandbox and hands its abort signal to the test state.
 *
 * @returns The sandbox and its controller.
 */
const setup = async function setup(): Promise<AbortFixture> {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-abort-');
  const controller: AbortController = new AbortController();
  const current: AbortState = abortRuntime().abortState;
  current.controller = controller;
  return { controller, sb };
};

/**
 * Runs the command tool once with the test's abort signal wired in.
 *
 * @param sb - Sandbox for the run.
 * @param controller - Controller whose signal drives the tool.
 * @returns The tool run result.
 */
const invoke = async (
  sb: DeepReadonly<Sandbox>,
  controller: DeepReadonly<AbortController>,
): Promise<RunSpecResult<unknown>> => await runSpec(commandTool, { args: ['-e', ''], command: 'node' }, sb, {
  allowCommands: ['node'],
  signal: controller.signal,
});

/** Suite title for the abort edge cases. */
const ABORT_SUITE = 'command abort edges';

/**
 * Asserts that a scenario run succeeds with the expected body.
 *
 * @param result - Completed command run.
 * @param body - Expected JSON body fields.
 * @returns Nothing after the assertions pass.
 */
const expectSuccess = function expectSuccess(
  result: DeepReadonly<RunSpecResult<unknown>>,
  body: DeepReadonly<Record<string, unknown>>,
): void {
  const parsed: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), 'command output');
  expect(parsed).toMatchObject(body);
};

/**
 * Asserts every expected mock counter.
 *
 * @param current - Current abort mock state.
 * @param counts - Expected counters.
 * @returns Nothing after the assertions pass.
 */
const expectCounters = function expectCounters(
  current: DeepReadonly<AbortState>,
  counts: DeepReadonly<AbortCounters>,
): void {
  for (const name of COUNTER_NAMES) {
    const expected: number | undefined = counts[name];
    if (expected !== NO_VALUE) {
      expect(current[name]).toBe(expected);
    }
  }
};

/**
 * Asserts one abort scenario end to end.
 *
 * @param scenario - Scenario row.
 * @returns Nothing after the assertions pass.
 */
const runScenario = async function runScenario(scenario: DeepReadonly<Scenario>): Promise<void> {
  const { controller, sb }: AbortFixture = await setup();
  const current: AbortState = abortRuntime().abortState;
  Object.assign(current, scenario.flags);
  const run: Promise<RunSpecResult<unknown>> = invoke(sb, controller);
  if ('error' in scenario) {
    await expect(run).rejects.toMatchObject({ code: scenario.error });
    if (scenario.pattern !== NO_VALUE) {
      await expect(run).rejects.toThrow(scenario.pattern);
    }
  } else {
    expectSuccess(await run, scenario.body);
  }
  expectCounters(current, scenario.counts ?? {});
};

describe(ABORT_SUITE, (): void => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, async (): Promise<void> => await runScenario(scenario));
  }
});
