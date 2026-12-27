import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TruncateInput } from './truncate-input.js';

/** Applies truncate sizing to one filesystem path. */
export interface TruncateApplier {
  readonly apply: (
    ctx: Ro<RunContext>,
    input: Ro<TruncateInput>,
    referenceSize: number,
    requested: string,
  ) => Promise<boolean>;
  readonly referenceSize: (ctx: Ro<RunContext>, reference: string) => Promise<number>;
}
