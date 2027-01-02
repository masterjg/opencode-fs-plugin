import { expect, it } from 'vitest';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import type { Ro } from '@/core/readonly/ro.js';
import { runCagedSupport } from '@support/tools/system/command/run-caged-support.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

const ABORTED_EXIT = 130;

const TIMEOUT_EXIT = 124;

const EXPIRY_BUDGET_MS = 10;

const NO_SPAWNS = 0;

const SPAWN_INCREMENT = 1;

it('kills a child aborted during spawn and reports interruption', async (): Promise<void> => {
  const controller = new AbortController();
  const child: CagedChild = procageFixtures.fakeRun();
  const result = await runCagedSupport.run(
    runCagedSupport.spawnChild(child, (): void => controller.abort()),
    { signal: controller.signal },
  );
  expect(result).toMatchObject({
    aborted: true,
    exitCode: ABORTED_EXIT,
    networkMode: 'disabled',
  });
});

it('reports aborted output failures as intact failed outcomes', async (): Promise<void> => {
  const controller = new AbortController();
  const child = procageFixtures.fakeRun({
    output: runCagedSupport.failingOutput('killed', (): void => controller.abort()),
  });
  const result = await runCagedSupport.run(runCagedSupport.spawnChild(child), {
    input: commandFixtures.cagedInput({
      /**
       * Handles the network operation.
       *
       * @returns The resulting value.
       */
      network: async (): Promise<boolean> => await Promise.resolve(true),
    }),
    signal: controller.signal,
  });
  expect(result).toMatchObject({
    aborted: true,
    exitCode: ABORTED_EXIT,
    networkMode: 'proxy',
  });
  expect(result.violations).toEqual([]);
});

it('maps output failures to unsupported errors', async (): Promise<void> => {
  const child = procageFixtures.fakeRun({
    output: runCagedSupport.failingOutput('output boom'),
  });
  await expect(runCagedSupport.run(runCagedSupport.spawnChild(child))).rejects.toMatchObject({
    code: 'unsupported',
    message: 'exec failed: output boom',
  });
});

it('maps spawn failures to unsupported errors', async (): Promise<void> => {
  await expect(runCagedSupport.run(runCagedSupport.spawnError('spawn boom'))).rejects.toMatchObject({
    code: 'unsupported',
    message: 'exec spawn failed: spawn boom',
  });
});

it('reports aborted spawn failures as interrupted', async (): Promise<void> => {
  const controller = new AbortController();
  await expect(runCagedSupport.run(
    runCagedSupport.spawnError('spawn boom', (): void => controller.abort()),
    { signal: controller.signal },
  )).rejects.toMatchObject({
    code: 'interrupted',
    message: 'exec interrupted.',
  });
});

it('kills and marks timed out when the budget expires', async (): Promise<void> => {
  let killed = false;
  const box: { release: (outcome: Ro<SpawnOutcome>) => void } = {
    /**
     * Placeholder release replaced by the output executor.
     *
     * @param outcome The outcome input.
     */
    release: (outcome: Ro<SpawnOutcome>): void => {
      expect(outcome).toBeDefined();
    },
  };
  const child = procageFixtures.fakeRun({
    /**
     * Kills the fake child and releases its hanging output.
     */
    kill: (): void => {
      killed = true;
      box.release(commandFixtures.spawnOutcome());
    },

    /**
     * Hangs until the deadline kill releases it.
     *
     * @returns The resulting value.
     */
    output: async (): Promise<SpawnOutcome> => await new Promise<SpawnOutcome>((resolve): void => {
      box.release = resolve;
    }),
  });
  const result = await runCagedSupport.run(runCagedSupport.spawnChild(child), {
    input: commandFixtures.cagedInput({ timeoutMs: EXPIRY_BUDGET_MS }),
  });
  expect(killed).toBe(true);
  expect(result).toMatchObject({
    exitCode: TIMEOUT_EXIT,
    timedOut: true,
  });
});

it('rejects pre-aborted runs before spawning', async (): Promise<void> => {
  const early = new AbortController();
  early.abort();
  let spawns = NO_SPAWNS;

  /**
   * Handles the spawn operation.
   *
   * @returns The resulting value.
   */
  const spawn = async (): Promise<CagedChild> => {
    await Promise.resolve();
    spawns += SPAWN_INCREMENT;
    return procageFixtures.fakeRun();
  };
  await expect(runCagedSupport.run(spawn, { signal: early.signal })).rejects.toMatchObject({
    code: 'interrupted',
    message: 'exec interrupted.',
  });
  expect(spawns).toBe(NO_SPAWNS);
});
