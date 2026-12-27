import type { MkdirInput } from './mkdir-input.js';
import type { MkdirOutcome } from './mkdir-outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Creates one mkdir directory target. */
export interface MkdirCreator {
  readonly create: (
    requested: string,
    target: Ro<ResolvedTarget>,
    input: Ro<MkdirInput>,
    mode: number | undefined,
  ) => Promise<MkdirOutcome>;
}
