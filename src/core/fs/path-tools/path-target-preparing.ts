import type { PreparedPath } from './prepared-path.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves and prepares a filesystem target for path-changing tools. */
export interface PathTargetPreparing {
  readonly prepare: (
    ctx: Ro<RunContext>,
    requested: string,
    noDereference: boolean,
    noCreate: boolean,
  ) => Promise<PreparedPath>;
}
