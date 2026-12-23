import { type ChildProcess, spawn } from 'node:child_process';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { magic1, magic2 } from '../magic-numbers.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { once } from 'node:events';
import { pgrepTool } from '../../src/tools/pgrep.js';
import { psTool } from '../../src/tools/ps.js';
import { runtimeCleanups } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { setup } from './batch1-branches-support.js';

/**
 * Kills one child process and waits for it to exit.
 *
 * @param child - Child process to stop.
 * @returns Nothing.
 */
const stop = async function stop(child: DeepReadonly<ChildProcess>): Promise<void> {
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

const registerCleanup = (
  first: DeepReadonly<ChildProcess>,
  second: DeepReadonly<ChildProcess>,
): void => {
  runtimeCleanups().push(async (): Promise<void> => {
    await stop(first);
    await stop(second);
  });
};

const pgrepChecks = async (
  sb: DeepReadonly<Sandbox>,
  first: DeepReadonly<ChildProcess>,
  second: DeepReadonly<ChildProcess>,
): Promise<void> => {
  const newest: RunSpecResult<unknown> = await runSpec(
    pgrepTool,
    {
      full: true,
      newest: true,
      pattern: 'sleep 60',
    },
    sb,
  );
  expect(newest.result.metadata.matched).toBe(magic1);
  expect([first.pid, second.pid]).toContain(Number(newest.result.stdout.toString().trim()));
  const oldest: RunSpecResult<unknown> = await runSpec(
    pgrepTool,
    {
      full: true,
      ignoreCase: true,
      oldest: true,
      pattern: 'SLEEP 60',
    },
    sb,
  );
  expect(oldest.result.metadata.matched).toBe(magic1);
};

const expectPsSort = async (
  sb: DeepReadonly<Sandbox>,
  firstPid: number,
  sortBy: string,
): Promise<void> => {
  const sorted: RunSpecResult<unknown> = await runSpec(
    psTool,
    {
      noHeader: true,
      pids: [process.pid, firstPid],
      sortBy,
    },
    sb,
  );
  expect(sorted.result.metadata.processes).toBe(magic2);
};

const psChecks = async (
  sb: DeepReadonly<Sandbox>,
  first: DeepReadonly<ChildProcess>,
): Promise<void> => {
  const firstPid: number = first.pid ?? process.pid;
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
  const none: RunSpecResult<unknown> = await runSpec(
    psTool,
    { command: 'no-such-process-xyz', noHeader: true },
    sb,
  );
  expect(none.result.stdout.toString()).toBe('');
};

const processBranchTest = async (): Promise<void> => {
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

describe('process branch coverage', (): void => {
  it('sorts multiple processes and filters case-insensitively', async (): Promise<void> => {
    await processBranchTest();
  });
});
