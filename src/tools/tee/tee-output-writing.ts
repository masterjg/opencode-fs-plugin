import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Writes tee output data to resolved sandbox output paths. */
export interface TeeOutputWriting {
  readonly run: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    data: Buf,
    append: boolean,
  ) => Promise<void>;
}
