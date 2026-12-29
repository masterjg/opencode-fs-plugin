import type { Child as CagedChild } from './child.js';
import type { SpawnOptions as ProcageSpawnOptions } from '../procage/spawn-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Minimal procage cage surface used by the command runner. */
export interface Cage {
  spawn: (
    command: readonly string[],
    options: Ro<ProcageSpawnOptions>,
  ) => Promise<CagedChild>;
}
