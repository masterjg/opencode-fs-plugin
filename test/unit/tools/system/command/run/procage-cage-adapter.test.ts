import { expect, it } from 'vitest';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { CageAdapter as ProcageCageAdapter } from '@/tools/system/command/procage/cage-adapter.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

interface FakeCage {
  readonly commands: readonly string[];
  readonly options: unknown[];
  readonly spawn: (
    command: readonly string[],
    options: unknown,
  ) => Promise<unknown>;
}

const outcome = (): SpawnOutcome => commandFixtures.spawnOutcome();

const fakeRun = (onCall: (call: string) => void): unknown => ({
  close: (): void => {
    onCall('close');
  },
  kill: (): void => {
    onCall('kill');
  },
  output: async (): Promise<SpawnOutcome> => {
    await Promise.resolve();
    onCall('output');
    return outcome();
  },
  violations: async (): Promise<readonly never[]> => {
    await Promise.resolve();
    onCall('violations');
    return [];
  },
});

const fakeCage = (onCall: (call: string) => void): FakeCage => {
  const commands: string[] = [];
  const options: unknown[] = [];
  return {
    commands,
    options,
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
  expect(cage.options).toHaveLength(TWO);
  child.close();
  child.kill();
  expect(await child.output({ timeout: ONE })).toEqual(outcome());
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
