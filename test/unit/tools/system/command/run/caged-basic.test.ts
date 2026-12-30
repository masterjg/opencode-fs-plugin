import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import { runCagedSupport } from '@support/tools/system/command/run-caged-support.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

const TIMEOUT_MS = 500;

const TIMED_OUT_EXIT = 124;

/**
 * Creates a fake child process that reports a timeout.
 *
 * @returns The fake caged child.
 */
const timedOutChild = (): ReturnType<typeof procageFixtures.fakeRun> => procageFixtures.fakeRun({
  /**
   * Produces the timed-out child output outcome.
   *
   * @returns The resulting value.
   */
  output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
    timedOut: true,
  })),
});

it('runs a caged child with disabled networking and filtered violations', async (): Promise<void> => {
  const child = procageFixtures.fakeRun({
    /**
     * Handles the output operation.
     *
     * @returns The resulting value.
     */
    output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
      stderr: Buffer.from('err'),
      stdout: Buffer.from('out'),
    })),

    /**
     * Handles the violations operation.
     *
     * @returns The resulting value.
     */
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
  /**
   * Handles the output operation.
   *
   * @returns The resulting value.
   */
  const output = async (): Promise<SpawnOutcome> => await Promise.resolve(
    commandFixtures.spawnOutcome({
      exitCode: null,
      stdout: Buffer.from('proxied'),
    }),
  );
  const runner = runCagedSupport.spawnChild(procageFixtures.fakeRun({ output }));
  const input = commandFixtures.cagedInput({
    input: Buffer.from('stdin'),

    /**
     * Handles the network operation.
     *
     * @returns The resulting value.
     */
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
  const child = timedOutChild();
  const result = await runCagedSupport.run(runCagedSupport.spawnChild(child), {
    input: commandFixtures.cagedInput(),
  });
  expect(result).toMatchObject({
    aborted: false,
    exitCode: TIMED_OUT_EXIT,
    timedOut: true,
  });
});
