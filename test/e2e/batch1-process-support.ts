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
interface Expectation {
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

/** Starts a long-lived child process that the test can inspect. */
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
export const liveCase: (name: string, steps: DeepReadonly<readonly Step[]>) => TestRow = (name, steps) => {
  const row: TestRow = { ...{ live: true, name }, ...{ steps } };
  return row;
};

/** Resolves a tool input factory against the live process. */
const resolveInput = (input: unknown, live: DeepReadonly<Live>): unknown => {
  if (typeof input === 'function') {
    return functionOf(input)(live);
  }
  return input;
};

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

type StepView = DeepReadonly<Step>;
type SandboxView = DeepReadonly<Readonly<Sandbox>>;
type LiveView = DeepReadonly<Live>;

const ANY_ERROR_CODE: string = '*';

/** Rejects one step with its expected error code. */
const rejectStep = async function rejectStep(step: StepView, input: unknown, sb: SandboxView): Promise<void> {
  const pending: Promise<RunSpecResult<never>> = runSpec(
    step.spec,
    input,
    sb,
  );
  if (step.code === ANY_ERROR_CODE) {
    await expect(pending).rejects.toBeTruthy();
    return;
  }
  await expect(pending).rejects.toMatchObject({ ...{ code: step.code } });
};

/** Runs one step and applies its expectations. */
type ApplyStep<T = Promise<void>> = (
  step: StepView,
  sb: SandboxView,
  live: LiveView,
) => T;

const applyStep: ApplyStep = async (step, sb, live): Promise<void> => {
  const input: unknown = resolveInput(step.input, live);
  if (step.code !== NO_VALUE) {
    await rejectStep(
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
};

/** Requires a live child process with a pid. */
export const livePid = function livePid(live: DeepReadonly<Live>): number {
  if (live !== NO_VALUE && live.pid !== NO_VALUE) {
    const pid: number = live.pid;
    return pid;
  }
  throw new Error('live process has no pid');
};

/** Runs one test row with a fresh sandbox and optional live process. */
export const runTestRow: (test: DeepReadonly<TestRow>) => Promise<void> = async test => {
  const sandbox: { readonly root: string; readonly sb: Sandbox } = await makeSandbox('fs-batch1-process-');
  const { sb } = sandbox;
  const live: Live = test.live ?? false ? sleeper() : NO_VALUE;
  const runStep = async function runStep(step: DeepReadonly<Step>): Promise<void> {
    await applyStep(
      step,
      sb,
      live,
    );
  };
  await eachSequential(test.steps, runStep);
};
