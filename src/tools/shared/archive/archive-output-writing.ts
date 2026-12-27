import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Writes archive output files with no-follow final opens. */
export interface ArchiveOutputWriting {
  readonly write: (
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
  ) => Promise<void>;
  readonly writeWithMode: (
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
    mode: number,
  ) => Promise<void>;
}
