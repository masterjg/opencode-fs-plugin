import type { InputTarget } from './input-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { RunContext } from '../../contracts/run-context.js';

/** Resolves and authorizes filesystem read targets for tool input paths. */
export interface ReadTargetResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
  ) => Promise<InputTarget[]>;
}
