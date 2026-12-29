import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import { runCagedSupport } from '@support/tools/system/command/run-caged-support.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';

const TIMEOUT_MS = 500;

const TIMED_OUT_EXIT = 124;

it('runs a caged child with disabled networking and filtered violations', async (): Promise<void> => {
  const child = procageFixtures.fakeRun({
    output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
      stderr: Buffer.from('err'),
      stdout: Buffer.from('out'),
    })),
    violations: async (): Promise<readonly CommandViolation[]> => await Promise.resolve([
      commandFixtures.violation({ operation: 'network-outbound', target: null }),
      commandFixtures.violation({ operation: 'read', target: 'relative' }),
    ]),
  });
  const result = await runCagedSupport.run(runCagedSupport.spawnChild(child), {
    input: commandFixtures.cagedInput({ timeoutMs: TIMEOUT_MS }),
  });
  expect(result).toMatchObject({
    aborted: false,
    exitCode: ExitCodes.success,
    networkMode: 'disabled',
    signal: null,
    stderr: Buffer.from('err'),
    stdout: Buffer.from('out'),
    timedOut: false,
  });
  expect(result.violations).toHaveLength(CollectionSizes.single);
});

it('passes input to proxied children and normalizes null exit codes', async (): Promise<void> => {
  const output = async (): Promise<SpawnOutcome> => await Promise.resolve(
    commandFixtures.spawnOutcome({
      exitCode: null,
      stdout: Buffer.from('proxied'),
    }),
  );
  const runner = runCagedSupport.spawnChild(procageFixtures.fakeRun({ output }));
  const input = commandFixtures.cagedInput({
    input: Buffer.from('stdin'),
    network: async (): Promise<boolean> => await Promise.resolve(true),
  });
  const result = await runCagedSupport.run(runner, { input });
  expect(result).toMatchObject({
    exitCode: ExitCodes.failure,
    networkMode: 'proxy',
    stdout: Buffer.from('proxied'),
  });
});

it('maps timed-out children to exit code 124', async (): Promise<void> => {
  const child = procageFixtures.fakeRun({
    output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
      timedOut: true,
    })),
  });
  const result = await runCagedSupport.run(runCagedSupport.spawnChild(child), {
    input: commandFixtures.cagedInput(),
  });
  expect(result).toMatchObject({
    aborted: false,
    exitCode: TIMED_OUT_EXIT,
    timedOut: true,
  });
});
