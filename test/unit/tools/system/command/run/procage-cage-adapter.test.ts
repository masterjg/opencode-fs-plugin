import { expect, it } from 'vitest';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { CageAdapter as ProcageCageAdapter } from '@/tools/system/command/procage/cage-adapter.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

interface FakeCage {
  readonly commands: readonly string[];
  readonly options: unknown[];
  readonly spawn: (
    command: readonly string[],
    options: unknown,
  ) => Promise<unknown>;
}

const OUTPUT_TIMEOUT_MS = 1;

const SPAWN_OPTION_COUNT = 2;

/**
 * Handles the outcome operation.
 *
 * @returns The resulting value.
 */
const outcome = (): SpawnOutcome => commandFixtures.spawnOutcome();

/**
 * Handles the fake run operation.
 *
 * @param onCall The on call input.
 * @returns The resulting value.
 */
const fakeRun = (onCall: (call: string) => void): unknown => ({
  /**
   * Closes the configured value.
   */
  close: (): void => {
    onCall('close');
  },

  /**
   * Handles the kill operation.
   */
  kill: (): void => {
    onCall('kill');
  },

  /**
   * Handles the output operation.
   *
   * @returns The resulting value.
   */
  output: async (): Promise<SpawnOutcome> => {
    await Promise.resolve();
    onCall('output');
    return outcome();
  },

  /**
   * Handles the violations operation.
   *
   * @returns The resulting value.
   */
  violations: async (): Promise<readonly never[]> => {
    await Promise.resolve();
    onCall('violations');
    return [];
  },
});

/**
 * Handles the fake cage operation.
 *
 * @param onCall The on call input.
 * @returns The resulting value.
 */
const fakeCage = (onCall: (call: string) => void): FakeCage => {
  const commands: string[] = [];
  const options: unknown[] = [];
  return {
    commands,
    options,

    /**
     * Handles the spawn operation.
     *
     * @param command The command input.
     * @param spawnOptions The spawn options input.
     * @returns The resulting value.
     */
    spawn: async (
      command: readonly string[],
      spawnOptions: unknown,
    ): Promise<unknown> => {
      await Promise.resolve();
      onCall('spawn');
      commands.push(...command);
      options.push(spawnOptions);
      return fakeRun(onCall);
    },
  };
};

it('rejects values without a cage spawn method', (): void => {
  expect((): ProcageCageAdapter => new ProcageCageAdapter('bad')).toThrow(
    'procage did not return a cage instance.',
  );
  expect((): ProcageCageAdapter => new ProcageCageAdapter(null)).toThrow(
    'procage did not return a cage instance.',
  );
  expect((): ProcageCageAdapter => new ProcageCageAdapter({})).toThrow(
    'procage did not return a cage instance.',
  );
});

it('adapts cage spawning, child control, output, and violations', async (): Promise<void> => {
  const calls: string[] = [];
  const cage = fakeCage((call: string): void => {
    calls.push(call);
  });
  const adapter = new ProcageCageAdapter(cage);
  const child = await adapter.spawn(['true'], {});
  const full = await adapter.spawn(['echo'], {
    cwd: '/tmp',
    env: { key: 'value' },
    stdin: true,
  });
  expect(cage.commands).toEqual(['true', 'echo']);
  expect(cage.options).toHaveLength(SPAWN_OPTION_COUNT);
  child.close();
  child.kill();
  expect(await child.output({ timeout: OUTPUT_TIMEOUT_MS })).toEqual(outcome());
  expect(await child.violations()).toEqual([]);
  full.close();
  expect(calls).toEqual([
    'spawn',
    'spawn',
    'close',
    'kill',
    'output',
    'violations',
    'close',
  ]);
});
