import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TrashBatch } from './trash-batch.js';
import type { TrashPaths } from './trash-paths.js';

/** Prepares the home-trash layout and moves paths into it. */
export interface TrashManaging {
  readonly prepare: (ctx: Ro<RunContext>) => Promise<TrashPaths>;
  readonly resolve: () => TrashPaths;
  readonly trash: (
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ) => Promise<string>;
  readonly trashAll: (
    ctx: Ro<RunContext>,
    requested: readonly string[],
  ) => Promise<TrashBatch>;
}
