import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpSource } from './cp-source.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves cp source paths and their metadata. */
export interface CpSourcesResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    flags: Ro<CpFlags>,
  ) => Promise<CpSource[]>;
}
