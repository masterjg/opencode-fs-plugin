import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Writes the final pipe output file through the sandbox and permission gate. */
export interface PipeFinalWriter {
  readonly write: (
    ctx: Ro<RunContext>,
    output: string,
    stdout: Buf,
    append: boolean,
  ) => Promise<void>;
}
