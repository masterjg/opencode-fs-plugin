import { ChildEnv as BuildChildEnv } from '@/tools/system/command/build/child-env.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { CreateAbortWatch } from '@/tools/system/command/guards/create-abort-watch.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { FilterViolations } from '@/tools/system/command/guards/filter-violations.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import type { SpawnOptions as ProcageSpawnOptions } from '@/tools/system/command/procage/spawn-options.js';
import type { Ro } from '@/core/readonly/ro.js';
import { Caged as RunCaged } from '@/tools/system/command/run/caged.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';

type RunnerSpawn = (
  command: readonly string[],
  options: Ro<ProcageSpawnOptions>,
) => Promise<CagedChild>;

interface RunOptions {
  readonly input?: Ro<CagedInput>;
  readonly signal?: Ro<AbortSignal>;
}

type OutputProducer = () => Promise<SpawnOutcome>;

const makeRunner = (spawn: RunnerSpawn): RunCaged => new RunCaged(
  procageFixtures.cageFactory(spawn),
  new BuildChildEnv(),
  new CreateAbortWatch(new IsAborted()),
  new FilterViolations(),
  new ErrnoErrorNormalizer(),
);

const delayed = async <T>(
  before: (() => void) | undefined,
  action: () => T,
): Promise<T> => {
  await Promise.resolve();
  if (typeof before !== 'undefined') {
    before();
  }
  return action();
};

const delayedSpawn = (
  produce: () => CagedChild,
  before?: () => void,
): RunnerSpawn => async (): Promise<CagedChild> => await delayed(before, produce);

const spawnChild = (child: Ro<CagedChild>, before?: () => void): RunnerSpawn => delayedSpawn(
  (): CagedChild => child,
  before,
);

const spawnError = (message: string, before?: () => void): RunnerSpawn => delayedSpawn(
  (): CagedChild => {
    throw new Error(message);
  },
  before,
);

const failingOutput = (
  message: string,
  before?: () => void,
): OutputProducer => async (): Promise<SpawnOutcome> => await delayed(
  before,
  (): SpawnOutcome => {
    throw new Error(message);
  },
);

const run = async (spawn: RunnerSpawn, options: Ro<RunOptions> = {}): Promise<ExecOutcome> => {
  const runner: RunCaged = makeRunner(spawn);
  let result: ExecOutcome | undefined;
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    result = await runner.run({
      ctx,
      input: options.input ?? commandFixtures.cagedInput(),
    });
  }, typeof options.signal === 'undefined' ? {} : { signal: options.signal });
  if (typeof result === 'undefined') {
    throw new Error('missing caged result');
  }
  return result;
};

/** Shared runner and spawn fixtures for run-caged unit tests. */
export const runCagedSupport = {
  failingOutput,
  run,
  spawnChild,
  spawnError,
};
