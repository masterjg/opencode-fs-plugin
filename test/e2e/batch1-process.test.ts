import {
  arrayOf,
  functionOf,
  jsonOf,
  recordOf,
  stringOf,
} from '../values.js';
import { type ChildProcess, spawn } from 'node:child_process';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic999999,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { killTool } from '../../src/tools/kill.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { pgrepTool } from '../../src/tools/pgrep.js';
import { psTool } from '../../src/tools/ps.js';
import { runtimeCleanups } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** A live child process available to a process check. */
type Live = ChildProcess | undefined;

/** A handler that validates one completed run. */
type Check = (result: DeepReadonly<RunSpecResult<never>>, live: DeepReadonly<Live>) => Promise<void> | void;

/** Result expectations applied before an optional custom check. */
interface Expectation {
  readonly metadata?: Record<string, unknown>;
  readonly stdoutContains?: string;
}

/** One tool call and the assertions applied to its result. */
interface Step {
  readonly check?: Check;

  /** Expected stable error code, or `"*"` for any rejection. */
  readonly code?: string;
  readonly expect?: Expectation;

  /** Tool input, or a factory that resolves it against the live child. */
  readonly input: unknown;
  readonly spec: AnySpec;
}

/** One named test and its ordered steps. */
interface TestRow {
  readonly live?: boolean;
  readonly name: string;
  readonly steps: readonly Step[];
}

/** One described group of named tests. */
interface Suite {
  readonly cases: readonly TestRow[];
  readonly title: string;
}

/**
 * Starts a long-lived child process that the test can inspect.
 *
 * @returns The running child, registered for teardown.
 */
const sleeper = (): ChildProcess => {
  const child: ChildProcess = spawn(
    'sleep',
    ['60'],
    { stdio: 'ignore' },
  );
  runtimeCleanups().push(async (): Promise<void> => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
    }
    await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolve();
      } else {
        child.once('exit', (): void => resolve());
      }
    });
  });
  return child;
};
const liveCase = (name: string, steps: DeepReadonly<readonly Step[]>): TestRow => ({
  live: true,
  name,
  steps,
});

const LIVE_CHECKS: Readonly<Record<'found' | 'dry' | 'terminated', Check>> = {
  dry: (result: DeepReadonly<RunSpecResult<never>>, live: DeepReadonly<Live>): void => {
    expect(result.result.stdout.toString()).toContain(`would signal ${String(live?.pid)}`);
    expect(live?.exitCode).toBeNull();
  },
  found: (result: DeepReadonly<RunSpecResult<never>>, live: DeepReadonly<Live>): void => {
    const pids: number[] = result.result.stdout.toString().split('\n')
      .filter(Boolean)
      .map(Number);
    expect(pids).toContain(live?.pid);
  },
  terminated: async (result: DeepReadonly<RunSpecResult<never>>, live: DeepReadonly<Live>): Promise<void> => {
    expect(result.result.metadata).toMatchObject({ dryRun: false, signal: 'TERM' });
    if (live === NO_VALUE) {
      throw new Error('live process is missing');
    }
    if (live.exitCode === null && live.signalCode === null) {
      await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
        live.once('exit', (): void => resolve());
      });
    }
    expect(live.exitCode !== null || live.signalCode !== null).toBe(true);
  },
};
const HELPERS: Readonly<{
  apply: (
    step: DeepReadonly<Step>,
    sb: DeepReadonly<Sandbox>,
    live: DeepReadonly<Live>,
  ) => Promise<void>;
  reject: (
    step: DeepReadonly<Step>,
    input: unknown,
    sb: DeepReadonly<Sandbox>,
  ) => Promise<void>;
  resolve: (input: unknown, live: DeepReadonly<Live>) => unknown;
}> = {
  apply: async (step: DeepReadonly<Step>, sb: DeepReadonly<Sandbox>, live: DeepReadonly<Live>): Promise<void> => {
    const input: unknown = HELPERS.resolve(step.input, live);
    if (step.code !== NO_VALUE) {
      await HELPERS.reject(
        step,
        input,
        sb,
      );
      return;
    }
    const result: RunSpecResult<never> = await runSpec(
      step.spec,
      input,
      sb,
    );
    if (step.expect?.stdoutContains !== NO_VALUE) {
      expect(result.result.stdout.toString()).toContain(step.expect.stdoutContains);
    }
    if (step.expect?.metadata !== NO_VALUE) {
      expect(result.result.metadata).toMatchObject(step.expect.metadata);
    }
    await step.check?.(result, live);
  },
  reject: async (step: DeepReadonly<Step>, input: unknown, sb: DeepReadonly<Sandbox>): Promise<void> => {
    const pending: Promise<RunSpecResult<never>> = runSpec(
      step.spec,
      input,
      sb,
    );
    if (step.code === '*') {
      await expect(pending).rejects.toBeTruthy();
      return;
    }
    await expect(pending).rejects.toMatchObject({ code: step.code });
  },
  resolve: (input: unknown, live: DeepReadonly<Live>): unknown => {
    if (typeof input === 'function') {
      return functionOf(input)(live);
    }
    return input;
  },
};
const UID: string = String(process.getuid?.() ?? magic0);

/**
 * Requires a live child process with a pid.
 *
 * @param live - Live child process.
 * @returns The process id.
 */
const livePid = (live: DeepReadonly<Live>): number => {
  if (live === NO_VALUE || live.pid === NO_VALUE) {
    throw new Error('live process has no pid');
  }
  return live.pid;
};
const SUITES: readonly Suite[] = [
  {
    cases: [
      {
        name: 'lists the current process as a table and JSON',
        steps: [
          {
            expect: { metadata: { processes: magic1 }, stdoutContains: String(process.pid) },
            input: { noHeader: true, pids: [process.pid] },
            spec: psTool,
          },
          {
            check: (result: DeepReadonly<RunSpecResult<never>>): void => {
              const rows: Record<string, unknown>[] = arrayOf(jsonOf(result.result.stdout.toString()), 'rows').map(
                (entry: unknown): Record<string, unknown> => recordOf(entry, 'row'),
              );
              const first: Record<string, unknown> = recordOf(rows[magic0], 'row');
              expect(first).toMatchObject({ pid: process.pid });
              expect(stringOf(first.command, 'command')).toContain('node');
            },
            input: { format: 'json', pids: [process.pid] },
            spec: psTool,
          },
        ],
      },
      {
        name: 'filters by user and command, sorts and limits',
        steps: [
          {
            expect: { metadata: { processes: magic1 } },
            input: {
              limit: magic1,
              noHeader: true,
              user: UID,
            },
            spec: psTool,
          },
          {
            expect: { metadata: { processes: magic1 } },
            input: {
              command: 'node',
              noHeader: true,
              pids: [process.pid],
            },
            spec: psTool,
          },
          {
            expect: { stdoutContains: String(process.pid) },
            input: {
              noHeader: true,
              pids: [process.pid],
              sortBy: 'rss',
            },
            spec: psTool,
          },
          {
            expect: { stdoutContains: String(process.pid) },
            input: {
              noHeader: true,
              pids: [process.pid],
              sortBy: 'start',
            },
            spec: psTool,
          },
          {
            code: 'invalid',
            input: { command: '[' },
            spec: psTool,
          },
        ],
      },
    ],
    title: 'ps',
  },
  {
    cases: [
      liveCase('finds processes by command line', [
        {
          check: LIVE_CHECKS.found,
          input: { full: true, pattern: 'sleep 60' },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(Number(result.result.stdout.toString().trim())).toBeGreaterThanOrEqual(magic1);
          },
          input: {
            count: true,
            full: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { metadata: { matched: magic1 } },
          input: {
            full: true,
            newest: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { metadata: { matched: magic1 } },
          input: {
            full: true,
            oldest: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { stdoutContains: ' ' },
          input: {
            delimiter: ' ',
            full: true,
            pattern: 'sleep',
          },
          spec: pgrepTool,
        },
        {
          check: LIVE_CHECKS.found,
          input: {
            full: true,
            ignoreCase: true,
            pattern: 'SLEEP 60',
          },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.metadata.matched).toBeGreaterThanOrEqual(magic1);
          },
          input: {
            full: true,
            pattern: 'sleep 60',
            user: UID,
          },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.exitCode).toBe(magic1);
          },
          input: { pattern: 'definitely-not-running-xyz' },
          spec: pgrepTool,
        },
        {
          code: 'invalid',
          input: { pattern: '[' },
          spec: pgrepTool,
        },
        {
          code: 'invalid',
          input: {
            newest: true,
            oldest: true,
            pattern: 'x',
          },
          spec: pgrepTool,
        },
      ]),
      liveCase('supports dry runs and real signals', [
        {
          check: LIVE_CHECKS.dry,
          input: (live: DeepReadonly<Live>): { dryRun: boolean; pids: number[] } => ({
            dryRun: true,
            pids: [livePid(live)],
          }),
          spec: killTool,
        },
        {
          check: LIVE_CHECKS.terminated,
          input: (live: DeepReadonly<Live>): { pids: number[]; signal: string } => ({
            pids: [livePid(live)],
            signal: 'TERM',
          }),
          spec: killTool,
        },
        {
          code: 'not-found',
          input: { pids: [magic999999] },
          spec: killTool,
        },
        {
          code: '*',
          input: { pids: [magic1] },
          spec: killTool,
        },
      ]),
    ],
    title: 'pgrep and kill',
  },
];
const runTestRow = async (test: DeepReadonly<TestRow>): Promise<void> => {
  const { sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-batch1-process-');
  const live: Live = test.live ?? false ? sleeper() : NO_VALUE;
  await eachSequential(test.steps, async (step): Promise<void> => {
    await HELPERS.apply(
      step,
      sb,
      live,
    );
  });
};
for (const suite of SUITES) {
  describe(suite.title, (): void => {
    for (const test of suite.cases) {
      it(test.name, async (): Promise<void> => {
        await runTestRow(test);
      });
    }
  });
}
