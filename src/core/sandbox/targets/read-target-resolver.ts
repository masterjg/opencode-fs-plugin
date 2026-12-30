import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Resolves and authorizes filesystem read targets for tool input paths.
 */
export interface ReadTargetResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
  ) => Promise<InputTarget[]>;
}
