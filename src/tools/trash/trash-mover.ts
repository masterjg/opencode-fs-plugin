import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TrashPaths } from './trash-paths.js';

/** Moves one resolved path into the XDG trash. */
export interface TrashMover {
  readonly move: (
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ) => Promise<void>;
}
