import { expect, it } from 'vitest';
import { BuildChildEnv } from '@/tools/command/build-child-env.js';
import type { CagedChild } from '@/tools/command/caged-child.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { CreateAbortWatch } from '@/tools/command/create-abort-watch.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FilterViolations } from '@/tools/command/filter-violations.js';
import { IsAborted } from '@/tools/command/is-aborted.js';
import { ONE } from '@/core/support/numbers/one.js';
import { procageFixtures } from '@support/tools/command/procage-fixtures.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RunCaged } from '@/tools/command/run-caged.js';
import type { SpawnOptions } from '@/tools/command/spawn-options.js';
import type { SpawnOutcome } from '@/tools/command/spawn-outcome.js';
import type { Violation } from '@/tools/command/violation.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type RunnerSpawn = (
  command: readonly string[],
  options: Ro<SpawnOptions>,
) => Promise<CagedChild>;

const TIMEOUT_MS = 500;

const TIMED_OUT_EXIT = 124;

const makeRunner = (spawn: RunnerSpawn): RunCaged => new RunCaged(
  procageFixtures.cageFactory(spawn),
  new BuildChildEnv(),
  new CreateAbortWatch(new IsAborted()),
  new FilterViolations(),
  new ErrnoErrorNormalizer(),
);

const spawning = (child: Ro<CagedChild>): RunnerSpawn => async (): Promise<CagedChild> => {
  await Promise.resolve();
  return child;
};

it('runs a caged child with disabled networking and filtered violations', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun({
      output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
        stderr: Buffer.from('err'),
        stdout: Buffer.from('out'),
      })),
      violations: async (): Promise<readonly Violation[]> => await Promise.resolve([
        commandFixtures.violation({ operation: 'network-outbound', target: null }),
        commandFixtures.violation({ operation: 'read', target: 'relative' }),
      ]),
    });
    const result = await makeRunner(spawning(child)).run({
      ctx,
      input: commandFixtures.cagedInput({ timeoutMs: TIMEOUT_MS }),
    });
    expect(result).toMatchObject({
      aborted: false,
      exitCode: ZERO,
      networkMode: 'disabled',
      signal: null,
      stderr: Buffer.from('err'),
      stdout: Buffer.from('out'),
      timedOut: false,
    });
    expect(result.violations).toHaveLength(ONE);
  });
});

it('passes input to proxied children and normalizes null exit codes', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun({
      output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
        exitCode: null,
        stdout: Buffer.from('proxied'),
      })),
    });
    const result = await makeRunner(spawning(child)).run({
      ctx,
      input: commandFixtures.cagedInput({
        input: Buffer.from('stdin'),
        network: async (): Promise<boolean> => await Promise.resolve(true),
      }),
    });
    expect(result).toMatchObject({
      exitCode: ONE,
      networkMode: 'proxy',
      stdout: Buffer.from('proxied'),
    });
  });
});

it('maps timed-out children to exit code 124', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun({
      output: async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome({
        timedOut: true,
      })),
    });
    const result = await makeRunner(spawning(child)).run({
      ctx,
      input: commandFixtures.cagedInput(),
    });
    expect(result).toMatchObject({
      aborted: false,
      exitCode: TIMED_OUT_EXIT,
      timedOut: true,
    });
  });
});
