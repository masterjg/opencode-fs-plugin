import type { CommandInput } from './command-input.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves and authorizes the command working directory. */
export interface WorkingDirectoryResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
  ) => Promise<ResolvedTarget>;
}
