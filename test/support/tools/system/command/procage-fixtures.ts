import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Factory as CageFactory } from '@/tools/system/command/cage/factory.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { Module as ProcageModule } from '@/tools/system/command/procage/module.js';
import type { Policy as ProcagePolicy } from '@/tools/system/command/procage/policy/policy.js';
import type { SpawnOptions as ProcageSpawnOptions } from '@/tools/system/command/procage/spawn-options.js';
import { RecordingCounts } from '@support/recording-counts.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';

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

interface FakeProcageOptions {
  readonly cageError?: string;
  readonly policyError?: string;
  readonly presetJson?: unknown;
  readonly withProxyError?: string;
}

class FakeCalls {
  public cages: number = RecordingCounts.initial;

  public withProxy: number = RecordingCounts.initial;

  public addCage(): void {
    this.cages += RecordingCounts.perEvent;
  }

  public addProxy(): void {
    this.withProxy += RecordingCounts.perEvent;
  }
}

const noop = (): void => {
  Reflect.get({}, 'noop');
};

const fakeRun = (parts: Ro<FakeRunParts> = {}): CagedChild => ({
  close: parts.close ?? noop,
  kill: parts.kill ?? noop,
  output: parts.output ?? (async (): Promise<SpawnOutcome> => await Promise.resolve(commandFixtures.spawnOutcome())),
  violations: parts.violations ?? (async (): Promise<readonly CommandViolation[]> => await Promise.resolve([])),
});

const fakeCage = (spawn?: FakeSpawn): CagedCage => {
  const defaultSpawn: FakeSpawn = async (): Promise<CagedChild> => await Promise.resolve(fakeRun());
  return {
    spawn: async (
      command: readonly string[],
      options: Ro<ProcageSpawnOptions>,
    ): Promise<CagedChild> => await (spawn ?? defaultSpawn)(command, options),
  };
};

const cageFactory = (spawn?: FakeSpawn): CageFactory => ({
  create: async (): Promise<CagedCage> => {
    await Promise.resolve();
    return fakeCage(spawn);
  },
});

const makeFakePolicy = (
  calls: Ro<FakeCalls>,
  withProxyError: string | undefined,
): ProcagePolicy => {
  const policy: ProcagePolicy = {
    withProxy: (): ProcagePolicy => {
      calls.addProxy();
      if (typeof withProxyError !== 'undefined') {
        throw new Error(withProxyError);
      }
      return policy;
    },
  };
  return policy;
};

const makeFakeCageConstructor = (
  calls: Ro<FakeCalls>,
  cageError: string | undefined,
): ProcageModule['cage'] => (): CagedCage => {
  calls.addCage();
  if (typeof cageError !== 'undefined') {
    throw new Error(cageError);
  }
  return fakeCage();
};

const makeFakePolicyApi = (
  options: Ro<FakeProcageOptions>,
  policy: ProcagePolicy,
): ProcageModule['policy'] => ({
  fromJSON: (): ProcagePolicy => {
    if (typeof options.policyError !== 'undefined') {
      throw new Error(options.policyError);
    }
    return policy;
  },
  preset: (): { readonly toJSON: () => unknown } => ({
    toJSON: (): unknown => options.presetJson ?? commandFixtures.policyDocument(),
  }),
});

const fakeProcage = (options: Ro<FakeProcageOptions> = {}): {
  readonly api: ProcageModule;
  readonly calls: FakeCalls;
} => {
  const calls = new FakeCalls();

  const policy: ProcagePolicy = makeFakePolicy(calls, options.withProxyError);

  const api: ProcageModule = {
    cage: makeFakeCageConstructor(calls, options.cageError),
    policy: makeFakePolicyApi(options, policy),
  };
  return { api, calls };
};

/** Shared fake procage cage, run, and module fixtures. */

export const procageFixtures = {
  cageFactory,
  fakeCage,
  fakeProcage,
  fakeRun,
  noop,
};
