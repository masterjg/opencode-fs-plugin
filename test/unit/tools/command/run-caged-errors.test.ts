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
import { ZERO } from '@/core/support/numbers/zero.js';

type RunnerSpawn = (
  command: readonly string[],
  options: Ro<SpawnOptions>,
) => Promise<CagedChild>;

const ABORTED_EXIT = 130;

const makeRunner = (spawn: RunnerSpawn): RunCaged => new RunCaged(
  procageFixtures.cageFactory(spawn),
  new BuildChildEnv(),
  new CreateAbortWatch(new IsAborted()),
  new FilterViolations(),
  new ErrnoErrorNormalizer(),
);

it('kills a child aborted during spawn and reports interruption', async (): Promise<void> => {
  const controller = new AbortController();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun();
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      controller.abort();
      return child;
    });
    const result = await runner.run({
      ctx,
      input: commandFixtures.cagedInput(),
    });
    expect(result).toMatchObject({
      aborted: true,
      exitCode: ABORTED_EXIT,
      networkMode: 'disabled',
    });
  }, { signal: controller.signal });
});

it('reports aborted output failures as intact failed outcomes', async (): Promise<void> => {
  const controller = new AbortController();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun({
      output: async (): Promise<SpawnOutcome> => {
        await Promise.resolve();
        controller.abort();
        throw new Error('killed');
      },
    });
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      return child;
    });
    const result = await runner.run({
      ctx,
      input: commandFixtures.cagedInput({
        network: async (): Promise<boolean> => await Promise.resolve(true),
      }),
    });
    expect(result).toMatchObject({
      aborted: true,
      exitCode: ABORTED_EXIT,
      networkMode: 'proxy',
    });
    expect(result.violations).toEqual([]);
  }, { signal: controller.signal });
});

it('maps output failures to unsupported errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const child = procageFixtures.fakeRun({
      output: async (): Promise<SpawnOutcome> => {
        await Promise.resolve();
        throw new Error('output boom');
      },
    });
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      return child;
    });
    await expect(runner.run({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'unsupported',
      message: 'exec failed: output boom',
    });
  });
});

it('maps spawn failures to unsupported errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      throw new Error('spawn boom');
    });
    await expect(runner.run({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'unsupported',
      message: 'exec spawn failed: spawn boom',
    });
  });
});

it('reports aborted spawn failures as interrupted', async (): Promise<void> => {
  const controller = new AbortController();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      controller.abort();
      throw new Error('spawn boom');
    });
    await expect(runner.run({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'interrupted',
      message: 'exec interrupted.',
    });
  }, { signal: controller.signal });
});

it('rejects pre-aborted runs before spawning', async (): Promise<void> => {
  const early = new AbortController();
  early.abort();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    let spawns = ZERO;
    const runner = makeRunner(async (): Promise<CagedChild> => {
      await Promise.resolve();
      spawns += ONE;
      return procageFixtures.fakeRun();
    });
    await expect(runner.run({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'interrupted',
      message: 'exec interrupted.',
    });
    expect(spawns).toBe(ZERO);
  }, { signal: early.signal });
});
