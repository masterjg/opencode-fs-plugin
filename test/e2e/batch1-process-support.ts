import { type ChildProcess, spawn } from 'node:child_process';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import {
  expect,
} from 'vitest';
import {
  functionOf,
} from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeCleanups } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** A live child process available to a process check. */
export type Live = ChildProcess | undefined;

/** A handler that validates one completed run. */
type Check = (result: DeepReadonly<RunSpecResult<never>>, live: DeepReadonly<Live>) => Promise<void> | void;

/** Result expectations applied before an optional custom check. */
export interface Expectation {
  readonly metadata?: Record<string, unknown>;
  readonly stdoutContains?: string;
}

/** One tool call and the assertions applied to its result. */
export interface Step {
  readonly check?: Check;

  /** Expected stable error code, or `"*"` for any rejection. */
  readonly code?: string;
  readonly expect?: Expectation;

  /** Tool input, or a factory that resolves it against the live child. */
  readonly input: unknown;
  readonly spec: AnySpec;
}

/** One named test and its ordered steps. */
export interface TestRow {
  readonly live?: boolean;
  readonly name: string;
  readonly steps: readonly Step[];
}

/** One described group of named tests. */
export interface Suite {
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
export const liveCase = (name: string, steps: DeepReadonly<readonly Step[]>): TestRow => ({
  live: true,
  name,
  steps,
});

export const LIVE_CHECKS: Readonly<Record<'found' | 'dry' | 'terminated', Check>> = {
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

/**
 * Requires a live child process with a pid.
 *
 * @param live - Live child process.
 * @returns The process id.
 */
export const livePid = (live: DeepReadonly<Live>): number => {
  if (live === NO_VALUE || live.pid === NO_VALUE) {
    throw new Error('live process has no pid');
  }
  return live.pid;
};
export const runTestRow = async (test: DeepReadonly<TestRow>): Promise<void> => {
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
