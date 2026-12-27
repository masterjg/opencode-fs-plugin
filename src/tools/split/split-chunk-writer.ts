import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves and writes split output chunks. */
export interface SplitChunkWriter {
  readonly write: (
    ctx: Ro<RunContext>,
    chunks: readonly Buf[],
    names: readonly string[],
  ) => Promise<void>;
}
