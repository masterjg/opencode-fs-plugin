import type { CagedChild } from './caged-child.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SpawnOptions } from './spawn-options.js';

/** Minimal procage cage surface used by the command runner. */
export interface CagedCage {
  spawn: (
    command: readonly string[],
    options: Ro<SpawnOptions>,
  ) => Promise<CagedChild>;
}
