import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TouchInput } from './touch-input.js';
import type { TouchTimes } from './touch-times.js';

/** Applies touch timestamps to one filesystem path. */
export interface TouchFileApplier {
  readonly apply: (
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
    base: Ro<TouchTimes>,
    requested: string,
  ) => Promise<boolean>;
}
