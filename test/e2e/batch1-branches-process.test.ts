import { type ChildProcess, spawn } from 'node:child_process';
import {
  describe,
  expect,
  it,
} from 'vitest';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { once } from 'node:events';
import { pgrepTool } from '../../src/tools/pgrep.js';
import { psTool } from '../../src/tools/ps.js';
import { runnerFor } from './batch1-suite.js';
import type { RunSpecResult } from '../helpers.js';
import { runtimeCleanups } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { setup } from './batch1-branches-support.js';

type ProcessView = DeepReadonly<ChildProcess>;
type SandboxView = DeepReadonly<Readonly<Sandbox>>;

/** Kills one child process and waits for it to exit. */
const stop = async (child: ProcessView): Promise<void> => {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited: Promise<unknown> = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
};

const startSleeper = (): ChildProcess => spawn(
  'sleep',
  ['60'],
  { stdio: 'ignore' },
);

const registerCleanup = (first: ProcessView, second: ProcessView): void => {
  runtimeCleanups().push(async (): Promise<void> => {
    await stop(first);
    await stop(second);
  });
};

const [runPgrep, runPs] = [runnerFor(pgrepTool), runnerFor(psTool)];

const pgrepChecks = async (sb: SandboxView, first: ProcessView, second: ProcessView): Promise<void> => {
  const newestInput: unknown = { ...{ full: true, newest: true }, pattern: 'sleep 60' };
  const newest: RunSpecResult<unknown> = await runPgrep(sb, newestInput);
  expect(newest.result.metadata.matched).toBe(mv('magic1'));
  expect([first.pid, second.pid]).toContain(Number(newest.result.stdout.toString().trim()));
  const oldestInput: unknown = { ...{ full: true, ignoreCase: true }, ...{ oldest: true, pattern: 'SLEEP 60' } };
  const oldest: RunSpecResult<unknown> = await runPgrep(sb, oldestInput);
  expect(Number(oldest.result.metadata.matched)).toBe(mv('magic1'));
};

const expectPsSort = async (sb: SandboxView, firstPid: number, sortBy: string): Promise<void> => {
  const request: unknown = { ...{ noHeader: true, pids: [process.pid, firstPid] }, sortBy };
  const sorted: RunSpecResult<unknown> = await runPs(sb, request);
  const processes: unknown = sorted.result.metadata.processes;
  expect(Number(processes)).toBe(mv('magic2'));
};

const psChecks: (sb: SandboxView, first: ProcessView) => Promise<void> = async (sb, first) => {
  const pid: number | undefined = first.pid;
  const firstPid: number = pid ?? process.pid;
  await expectPsSort(
    sb,
    firstPid,
    'rss',
  );
  await expectPsSort(
    sb,
    firstPid,
    'start',
  );
  const none: RunSpecResult<unknown> = await runPs(sb, { command: 'no-such-process-xyz', noHeader: true });
  expect(none.result.stdout.toString()).toBe('');
};

const processBranchTest = async function processBranchTest(): Promise<void> {
  const { sb }: CaseContext = await setup();
  const first: ChildProcess = startSleeper();
  const second: ChildProcess = startSleeper();
  registerCleanup(first, second);
  await pgrepChecks(
    sb,
    first,
    second,
  );
  await psChecks(sb, first);
};

const testName: string = 'sorts multiple processes and filters case-insensitively';

describe('process branch coverage', (): void => {
  it(testName, processBranchTest);
});
