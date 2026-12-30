import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Factory as CageFactory } from '@/tools/system/command/cage/factory.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { SpawnOptions as ProcageSpawnOptions } from '@/tools/system/command/procage/spawn-options.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

interface FakeRunParts {
  readonly close?: () => void;
  readonly kill?: () => void;
  readonly output?: () => Promise<SpawnOutcome>;
  readonly violations?: () => Promise<readonly CommandViolation[]>;
}

type FakeSpawn = (
  command: readonly string[],
  options: Ro<ProcageSpawnOptions>,
) => Promise<CagedChild>;

/**
 * Handles the noop operation.
 */
const noop = (): void => {
  Reflect.get({}, 'noop');
};

/**
 * Handles the fake run operation.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const fakeRun = (parts: Ro<FakeRunParts> = {}): CagedChild => ({
  close: parts.close ?? noop,
  kill: parts.kill ?? noop,
  output: parts.output ?? (async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome())),
  violations: parts.violations ?? (async (): Promise<readonly CommandViolation[]> => await Promise.resolve([])),
});

/**
 * Handles the fake cage operation.
 *
 * @param spawn The spawn input.
 * @returns The resulting value.
 */
const fakeCage = (spawn?: FakeSpawn): CagedCage => {
  /**
   * Handles the default spawn operation.
   *
   * @returns The resulting value.
   */
  const defaultSpawn: FakeSpawn = async (): Promise<CagedChild> => await Promise.resolve(fakeRun());
  return {
    /**
     * Handles the spawn operation.
     *
     * @param command The command input.
     * @param options The options input.
     * @returns The resulting value.
     */
    spawn: async (
      command: readonly string[],
      options: Ro<ProcageSpawnOptions>,
    ): Promise<CagedChild> => await (spawn ?? defaultSpawn)(command, options),
  };
};

/**
 * Handles the cage factory operation.
 *
 * @param spawn The spawn input.
 * @returns The resulting value.
 */
const cageFactory = (spawn?: FakeSpawn): CageFactory => ({
  /**
   * Creates the configured value.
   *
   * @returns The resulting value.
   */
  create: async (): Promise<CagedCage> => {
    await Promise.resolve();
    return fakeCage(spawn);
  },
});

/**
 * Shared fake procage cage and run fixtures.
 */
export const fakeCageSupport = {
  cageFactory,
  fakeCage,
  fakeRun,
  noop,
};
