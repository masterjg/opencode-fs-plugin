import type { CagedChild } from './caged-child.js';
import type { ProcageSpawnOptions } from './procage-spawn-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Minimal procage cage surface used by the command runner. */
export interface CagedCage {
  spawn: (
    command: readonly string[],
    options: Ro<ProcageSpawnOptions>,
  ) => Promise<CagedChild>;
}
