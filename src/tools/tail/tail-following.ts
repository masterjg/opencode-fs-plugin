import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TailRange } from './tail-range.js';

/** Follows appended file data for a bounded interval. */
export interface TailFollowing {
  readonly output: (
    ctx: Ro<RunContext>,
    target: Ro<InputTarget>,
    view: Ro<TailRange>,
  ) => Promise<Buffer[]>;
}
