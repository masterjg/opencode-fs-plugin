import { expect, it } from 'vitest';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import { runCagedSupport } from '@support/tools/system/command/run-caged-support.js';

const ABORTED_EXIT = 130;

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
