import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { SpawnOptions as ProcageSpawnOptions } from '@/tools/system/command/procage/spawn-options.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Minimal procage cage surface used by the command runner.
 */
export interface Cage {
  spawn: (
    command: readonly string[],
    options: Ro<ProcageSpawnOptions>,
  ) => Promise<CagedChild>;
}
