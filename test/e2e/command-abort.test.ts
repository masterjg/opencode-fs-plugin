import {
  type AbortCounters,
  type AbortFlags,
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
  magic0,
  magic1,
  magic130,
  magic2,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { aroundRuntime } from './command-mock-runtime.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { jsonRecordOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> =>
  (await import('./command-mock-procage.js')).procageMock('abort'));

aroundRuntime((): { abortState: AbortState } => ({ abortState: freshState() }));

interface RejectedRun {
  counts?: AbortCounters;
  error: string;
  flags: AbortFlags;
  name: string;
  pattern?: RegExp;
}

interface CompletedRun {
  body: Record<string, unknown>;
  counts?: AbortCounters;
  flags: AbortFlags;
  name: string;
}

type Scenario = RejectedRun | CompletedRun;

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
): Promise<RunSpecResult<unknown>> =>
  await runSpec(commandTool, { args: ['-e', ''], command: 'node' }, sb, {
    allowCommands: ['node'],
    signal: controller.signal,
  });

const SCENARIOS: readonly Scenario[] = [
  {
    counts: {
      cages: magic1,
      closed: magic0,
      spawns: magic0,
    },
    error: 'interrupted',
    flags: { startAborts: true },
    name: 'refuses to spawn when the abort arrives during cage construction',
  },
  {
    counts: { cages: magic1, spawns: magic0 },
    error: 'interrupted',
    flags: { startAborts: true, startThrows: true },
    name: 'does not fall back to an offline child when proxy setup aborts and fails',
  },
  {
    body: {
      exitCode: magic0,
      network: false,
      networkMode: 'disabled',
    },
    counts: {
      cages: magic2,
      closed: magic1,
      spawns: magic1,
    },
    flags: { startThrows: true },
    name: 'falls back to networking off when proxy setup fails without an abort',
  },
  {
    body: { aborted: true, exitCode: magic130 },
    counts: { kills: magic1, spawns: magic1 },
    flags: { spawnAborts: true },
    name: 'kills a child when the abort arrives during spawn',
  },
  {
    counts: { kills: magic0 },
    error: 'interrupted',
    flags: { spawnAborts: true, spawnThrows: true },
    name: 'fails as interrupted when spawn rejects after an abort',
  },
  {
    body: {
      aborted: true,
      exitCode: magic130,
      timedOut: false,
    },
    counts: { closed: magic1 },
    flags: { outputAborts: true, outputThrows: true },
    name: 'reports a child output failure after an abort as interrupted',
  },
  {
    error: 'unsupported',
    flags: { outputThrows: true },
    name: 'reports a child output failure without an abort as unsupported',
    pattern: /exec failed/u,
  },
  {
    error: 'unsupported',
    flags: { spawnThrows: true },
    name: 'reports a spawn failure when no abort occurred',
    pattern: /exec spawn failed/u,
  },
  {
    counts: {
      cages: magic0,
      closed: magic0,
      kills: magic0,
      spawns: magic0,
    },
    error: 'unsupported',
    flags: { invalidPolicy: true },
    name: 'rejects an invalid procage policy document',
    pattern: /Invalid procage policy document/u,
  },
];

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
