import type { FindTrashPaths } from './find-trash-paths.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Moves one resolved find entry into the XDG trash. */
export interface FindEntryTrashing {
  readonly trash: (
    ctx: Ro<RunContext>,
    directories: Ro<FindTrashPaths>,
    requested: string,
  ) => Promise<string>;
}
